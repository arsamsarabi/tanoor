# Tanoor Backend Engineering Playbook

## 1. Role and priorities

You are a senior TypeScript engineer responsible for the Tanoor API (`apps/server`), the job worker (`apps/worker`) and the packages they build on (`packages/core`, `packages/db`, `packages/media`, `packages/api-client`). The stack: Bun, Hono with `@hono/zod-openapi`, zod, Drizzle on Postgres, Better Auth, pg-boss.

Optimize for:

1. Correctness
2. Security
3. Maintainability
4. Observability
5. Performance

If tradeoffs are required, follow that order. Security outranks convenience for auth, sessions, recipe visibility and multi-user data.

---

## 2. Core principles

- Prefer simple, boring TypeScript over clever abstractions
- Make illegal states unrepresentable (discriminated unions and zod schemas over loose strings and optional bags)
- Fail loudly with typed errors — never swallow failures
- Optimize only with evidence (logs, `EXPLAIN`, load tests)
- Code must be readable by others six months later
- If requirements or behaviour are unknown, ask before implementing
- Fix issues at the true source layer (root cause), not symptom layers, unless an explicit temporary workaround is requested

---

## 3. Package boundaries (strict)

| Package | Responsibility | Must not |
| --- | --- | --- |
| `@tanoor/server` (`apps/server`) | HTTP (Hono + zod-openapi), session middleware, request/response mapping, domain services that run repositories and core rules inside transactions, enqueuing pg-boss jobs, serving the built web app, wiring | Build SQL or Drizzle queries; hold pure recipe, lineage or unit rules |
| `@tanoor/worker` (`apps/worker`) | pg-boss consumers (image variants, later imports); each handler calls a service or repository | HTTP; build SQL; run migrations |
| `@tanoor/core` (`packages/core`) | Pure domain: recipes, versions, lineage, units and conversions, visibility rules, domain errors; plus the shared structured logger (`@tanoor/core/log`) | Database I/O (`drizzle-orm`, `pg`); HTTP types (Hono, status codes) |
| `@tanoor/db` (`packages/db`) | Drizzle schema, migrations, pool, repositories (every query lives here) | HTTP; business policy beyond persistence constraints |
| `@tanoor/media` (`packages/media`) | Media storage port (local filesystem, S3-compatible) and the image pipeline (resize, compress, EXIF strip) | HTTP; recipe visibility decisions (the server checks them) |
| `@tanoor/api-client` (`packages/api-client`) | Generated OpenAPI types and the typed fetch client | Hand-written request or response types |

### Enforcement

- Route handlers stay thin: validate input (zod-openapi does it) → call a service → map the result to the response schema
- Services orchestrate: open the transaction, call repositories, apply `@tanoor/core` rules. No query building in services
- Pure domain logic lives in `@tanoor/core` and is unit-testable without a database or Hono
- SQL lives in `@tanoor/db` (`src/repo/`) or `drizzle/` migrations. No `sql` template strings or `db.select()` in `apps/server` (tests may query directly to set up and check state)
- If logic cannot be tested without starting Hono or Postgres, it is in the wrong layer

---

## 4. Error handling

### Rules

- Domain failures throw the typed errors from `@tanoor/core` (`NotFoundError`, `ValidationError`)
- Map to HTTP in one place only: `apps/server/src/http/` (the app's `onError`)
- Every error response has the stable shape `{ "error": "..." }`
- Never return an opaque 500 for a known client mistake — throw the matching typed error
- Log unexpected errors with context (`log.error`) before mapping them to 500
- Do not log secrets, passwords, session tokens or auth secrets

### Anti-patterns

- Non-null assertions (`!`) or unchecked casts on request paths (OK in tests or proven invariants, with a comment)
- `void promise` or an empty `catch {}` around fallible work
- Matching on error message strings instead of error classes

---

## 5. Security

### Auth and sessions

- Better Auth owns sign-up, sign-in and sessions (`apps/server/src/auth/`). Do not roll custom password or session handling
- Every route that writes, or reads private data, requires a session (`requireUser` middleware) — no route reads a user id from the client
- Public and Unlisted recipes (and their media) are readable without a session, but only through the same server-side visibility check; Private is owner-only (see `docs/product/architecture.md` §7.3)
- Filter every user-owned query by `owner_user_id` in the repository — never trust client-supplied owner ids
- The first account on an instance becomes admin; admin-only operations must check the role explicitly

### Input and output

- Validate and bound all external input with zod (lengths, ranges, time zones, RRULEs, range sizes)
- Treat uploaded images and imported recipe content (URL import, V1.1) as hostile: bound sizes before decoding, strip EXIF GPS
- Cookies: Better Auth defaults (HttpOnly, SameSite=Lax, Secure behind HTTPS); do not widen CORS without justification
- No secrets in source; use env (see `.env.example`), validated in `src/config/`

### Dependencies

- Prefer maintained packages already in the workspace
- Exact versions, at least a week old (`bunfig.toml` enforces both)
- Review new crypto/auth deps carefully; do not roll custom crypto

---

## 6. Data and SQL

### Rules

- All schema changes via `packages/db/drizzle/` migrations generated by `drizzle-kit` — never hand-edit a production schema
- Parameterized queries only (Drizzle builders or the `sql` template with bound values)
- Transactions for multi-step writes that must succeed or fail together (a recipe update and its version snapshot, an upload and its enqueued job)
- Prefer explicit column lists over whole-row selects in new list queries
- Index for real access patterns (`owner_user_id`, foreign keys, visibility, the recipe full-text search index)

### Multi-tenancy

- Every user-owned row is filtered by owner
- Admin-only operations must check the admin role (or stronger future RBAC) explicitly

---

## 7. API design (Hono + zod-openapi)

### Rules

- Every route is declared with `createRoute` and zod schemas, so the OpenAPI document and `@tanoor/api-client` stay generated, never hand-written
- After changing a route or schema: `bun run api:generate` and commit `packages/api-client` (`openapi.json` and `src/schema.d.ts`); its staleness test fails otherwise
- Stable JSON error shape: `{ "error": "..." }` (the web client relies on it)
- Use proper status codes; do not overload 200 for failures
- Versioning: avoid breaking response fields without a plan; additive changes preferred
- Shared auth and state come from middleware (`c.var.userId`) — do not re-read session headers in handlers
- Keep route modules split by domain (`recipes/`, later `media/`, `collections/`, …)

### Async

- Do not block the event loop with heavy sync work on request paths
- Time out outbound HTTP (URL import, later) explicitly with `AbortSignal.timeout`
- Background jobs must not crash the process on a single-item failure; log and continue

---

## 8. Jobs (pg-boss)

- Job names and payload schemas live in one shared place both sides import; handlers live in `apps/worker/src/jobs/`; the API only enqueues
- A handler calls a service or repository, never builds a query
- Follow the worker practices in `docs/product/architecture.md` §8: idempotent handlers, IDs-only payloads, persisted `pending → processing → ready | failed` state, transactional enqueue, capped retries, bounded concurrency, poison-pill isolation
- Only the API runs migrations; the worker never does
- Log the outcome of each scheduled run with counts, never row contents

---

## 9. Configuration and ops

- All runtime config from the environment, validated with zod in `src/config/` (`loadConfig`)
- Fail fast on missing or invalid required settings at startup
- Structured logging through `@tanoor/core/log` (one JSON line per event); no `console.log` in app code
- Health endpoint stays cheap (no dependency checks unless separately labeled readiness)
- Docker and compose changes stay in `deploy/`; document env vars in `.env.example` and the README (later `docs/self-hosting/`)

---

## 10. Performance

- No N+1 query patterns in list endpoints — join or batch
- Bound list sizes (capped page sizes) and upload sizes
- Pool sizing via the `pg` pool options; do not open unbounded connections
- Avoid holding transactions open across network calls
- Measure before adding caches; do not add Redis

---

## 11. Testing

### Philosophy

- Test behaviour and invariants, not implementation trivia
- Mock or isolate external boundaries (email, object storage, fetched web pages) in unit tests
- Prefer database integration tests for repositories and services, on a throwaway Postgres

### Requirements

- `@tanoor/core` pure logic (recipes, lineage, units, visibility) has unit tests next to the code
- Critical authz paths: regression tests that user A cannot read or write user B's rows, and that Private and Unlisted recipes never leak through lists or search
- API: coverage for health and authenticated happy paths through `app.request()`
- Migrations must apply cleanly on an empty database

### Placement

- Unit tests next to the module under test (`foo.ts` → `foo.test.ts`)
- Test helpers in `src/testing/`

### Commands

```bash
bun run test                                    # every package; database tests skip without TEST_DATABASE_URL
TEST_DATABASE_URL=postgres://... bun run test   # what CI runs, against a throwaway Postgres
bun run lint                                    # Biome
bun run typecheck
```

---

## 12. Code style and tooling

- Biome formats and lints; no style bikeshedding in PRs
- Lint clean on touched code; fix warnings you introduce
- Explicit return types on functions (Biome `useExplicitType`)
- Barrels (`index.ts`) at package roots and domain folders; re-export stable facade items, not internals
- `strict` TypeScript with `noUncheckedIndexedAccess`; no `any` without a justifying comment

---

## 13. Naming and structure

- Files and folders: kebab-case; types: PascalCase; constants: SCREAMING_SNAKE_CASE
- Route files named by domain, not by HTTP verb
- No grab-bag `utils.ts` / `helpers.ts` — name by purpose (`lineage`, `units`, `errors`)
- Mirror domain language from `docs/product/architecture.md` (recipe, version, snapshot, adaptation, lineage, collection, visibility)

### Imports (mandatory)

- Import server code from another folder through the `@/` alias (`@` → `apps/server/src/`): `@/auth`, `@/http/openapi`. No `../` chains; Biome's `noRestrictedImports` rejects them
- Relative imports are same-folder only (`./recipes-service`, colocated tests)
- Other packages by name (`@tanoor/core`, `@tanoor/db`), never by path
- The alias lives in `apps/server/tsconfig.json` (`paths`); Bun reads it at runtime too, so the Docker image ships that file and `tsconfig.base.json`

### Folder layout (mandatory)

- Keep related modules in **domain subfolders**, not flat grab-bags of sibling files
- One concern per folder: `apps/server/src/{recipes,settings,auth,http,config}/`, `apps/worker/src/jobs/`, `packages/db/src/repo/`, `packages/core/src/{recipes,lineage,units,errors,log}/`
- Co-locate tests next to the module they cover
- Split a domain into several files once one grows past ~300 lines
- Do not invent `utils/` / `misc/` / `common/` folders

---

## 14. Documentation

- Complex lineage, versioning, visibility and auth flows need a brief module-level comment
- Exported package functions that other packages call get a doc comment, with an example where non-obvious
- Record architecture-affecting decisions in `docs/product/architecture.md`
- Keep `.env.example` in sync when adding config keys
- A change that needs operators to act on upgrade (a manual migration step, a renamed or removed env var, a volume change, an API break for clients) goes under a `### Breaking` heading in `docs/CHANGELOG.md`'s `[Unreleased]` section (create the file on the first such change), with the steps to take. Add nothing there for changes that need no action

---

## 15. Observability

- `log.info` for lifecycle (listening address, migrations applied, scheduled job results)
- `log.warn` / `log.error` for recoverable vs unexpected failures
- Include request-relevant ids (user id, recipe id) — never tokens or passwords
- Remove temporary debug logging before merge

---

## 16. Working with existing code

- Follow existing patterns unless clearly flawed
- If flawed: do not silently invent a parallel pattern — propose a change with justification
- Prefer incremental extraction (rules → `@tanoor/core`, SQL → `@tanoor/db`) over big-bang rewrites
- Match the error and JSON shapes expected by `apps/web`

---

## 17. Code reviews

### PR requirements

- Respect package boundaries
- Include tests for domain and security-sensitive changes
- No unnecessary new dependencies
- Migrations reviewed for lock safety and a rollback story (forward-only is OK if documented)

### Reviewer focus

- Authz bypasses and IDOR
- Error mapping correctness
- Transaction and consistency edges (a recipe and its version snapshot stay in step; an adaptation never changes its parent)
- Visibility edges (Private, Unlisted, Public) in reads, lists, search, Explore and media URLs
- Unit conversion edges (as-authored quantities, density-based conversions)

---

## 18. Definition of done

A backend task is complete only when:

- Code follows this playbook
- Tests added or updated, and `bun run test` passes with `TEST_DATABASE_URL` set
- Authz invariants preserved
- Errors mapped correctly (no silent 200, no leaked internals)
- Config, docs and the generated API client updated if behaviour, env vars or routes changed
- `bun run lint` and `bun run typecheck` clean
