# Tanoor — Architecture

> Mirror of `tanoor-infra/docs/architecture/ARCHITECTURE.md`, which is canonical. Change that file first, then copy it here.

**Status:** Approved for MVP scaffolding  
**Last updated:** 2026-12-06  
**Product input:** `tanoor-infra` PRODUCT_SPECIFICATION.md  
**Decision log:** `tanoor-infra` decisions.md

This document is the engineering source of truth for stack, topology, domain shape, and non-negotiable implementation practices. It does **not** replace the product roadmap; it constrains how that roadmap is built.

When the `tanoor` application repository is scaffolded, mirror this file to `tanoor/docs/product/architecture.md` (Homa convention) and keep the two in sync or designate one canonical copy.

---

## 1. Context and goals

Tanoor is an AGPL-3.0, self-hostable recipe and cooking platform with an optional **single-tenant** managed offering. MVP is a personal recipe book + cooking mode as an installable **PWA**, multi-user-ready from day one, with recipe **lineage** and **version history** modelled even before social features ship.

Architecture goals:

- Same product binary for self-host and managed single-tenant.
- Operator-simple Compose stack (no extra search engine in MVP).
- Domain model that survives households, meal planning, Homa OAuth link, and offline-first later.
- Reuse proven patterns from Homa (stack, auth, jobs, OpenAPI) without coupling release cycles.

---

## 2. Repository topology

| Repository | Responsibility |
| ---------- | ---------------- |
| **`tanoor`** | Application monorepo: web, API, worker, shared packages, Docker deploy templates for the app |
| **`tanoor-infra`** | Product & architecture docs, brand, public site/docs (later), OpenTofu / managed provisioning (later), ops runbooks |

Canonical product and architecture docs live in `tanoor-infra` until/unless the app repo takes ownership of contributor-facing technical docs.

---

## 3. Stack

Mirror Homa unless a Tanoor-specific need forces a deliberate exception (documented in `tanoor-infra` decisions.md).

| Layer | Choice |
| ----- | ------ |
| Runtime / workspaces | Bun |
| API | Hono + OpenAPI (`@hono/zod-openapi`) |
| Auth | Better Auth (email/password, verification, recovery; OAuth/passkeys later) |
| DB / ORM | PostgreSQL + Drizzle |
| Jobs | pg-boss (Postgres-backed) |
| Web | React + Vite + **shadcn/ui (Radix UI) + Tailwind CSS** + TanStack Query/Router (ADR-007) |
| i18n | i18next (English UI in MVP; RTL-capable layout preferred) |
| Lint/format | Biome |
| E2E | Playwright |
| Packaging | Docker Compose |

**UI identity:** shadcn/ui on Radix primitives, styled with Tailwind (deliberate exception to the Homa mirror, ADR-007). Components live in the app repo as owned code; distinctiveness comes from brand theme tokens, typography, and cooking-specific layouts.

**Licence:** Application AGPL-3.0.

---

## 4. Runtime topology

Modular monolith: one logical product, multiple processes in Compose.

```mermaid
flowchart LR
  subgraph clients [Clients]
    PWA[Web_PWA]
  end
  subgraph compose [Docker_Compose_Instance]
    Web[apps_web]
    API[apps_server]
    Worker[apps_worker]
    PG[(Postgres)]
    FS[Media_Storage]
  end
  PWA --> Web
  PWA --> API
  API --> PG
  API --> FS
  Worker --> PG
  Worker --> FS
  API -->|enqueue_jobs| PG
```

| Process | Role |
| ------- | ---- |
| `apps/web` | Vite build served by the API container (no separate web container) |
| `apps/server` | HTTP API, auth, authorisation, enqueue jobs, optional sync fast-path for tiny images |
| `apps/worker` | pg-boss consumers: image variants; later URL import / AI assist |
| Postgres | Primary data store + job queue |
| Media storage | Local filesystem default; S3-compatible optional via storage port |

No separate media microservice in MVP. No Meilisearch/Typesense in MVP Compose.

---

## 5. Target monorepo layout (`tanoor`)

```
tanoor/
  apps/
    web/          # shadcn/ui + Tailwind PWA, cooking mode, i18next
    server/       # Hono OpenAPI, Better Auth, HTTP adapters
    worker/       # pg-boss consumers
  packages/
    core/         # Pure domain: recipes, lineage, units, authz helpers
    db/           # Drizzle schema, repos, migrations
    api-client/   # OpenAPI-generated client
    media/        # Storage port + image pipeline
  deploy/
    docker/       # compose.yaml, compose.dev.yaml, Dockerfile(s)
```

Domain logic belongs in `packages/core` and is tested without HTTP. `apps/server` and `apps/worker` are adapters.

---

## 6. API style

- Hono routes with Zod schemas and OpenAPI generation (Homa pattern).
- Version via URL or explicit compatibility policy documented at first public API; prefer additive changes.
- Session/cookie auth via Better Auth for the web app; design so OAuth2/OIDC **as a provider** for Homa linking is possible later without password sharing.
- Errors: stable machine-readable codes from `packages/core` where practical.

---

## 7. Domain model

### 7.1 Recipes and versions

- **`recipes`**: current live state (authoritative for reads/cooking when online).
- **`recipe_versions`**: immutable rows; each stores a **full structured JSON snapshot** plus editor, timestamp, and monotonic version number.
- Every meaningful edit runs in **one transaction**: update live recipe + insert version snapshot.
- Inspect history = read snapshots. **Restore** (V1.1+): write snapshot contents back to live recipe **and** insert a new version (never rewrite or delete history).

### 7.2 Lineage (adaptations)

- **Bookmark / save to collection** ≠ new recipe.
- **Adaptation**: new recipe with `parent_recipe_id` and optional `adapted_from_version_id`.
- Adaptation has independent owner, ingredients, steps, media, metadata.
- Parent is never mutated by adaptations; parent edits do not mutate existing adaptations.
- Multi-generation links are first-class (`parent_recipe_id` chain).
- MVP UI: Adapt + “based on …” attribution; family-tree browser later.

### 7.3 Visibility and authz

- `private` | `unlisted` | `public`; default private.
- Cover image required before Unlisted/Public.
- **All checks server-side**; UI hiding is not security.
- Future: Followers / Subscribers (instance feature flag for subscriptions).

### 7.4 Organisation

- Categories, collections (M2M), tags—kept conceptually separate.
- Favourites; structured diet styles + allergens on recipes.
- User profile preferences use the **same vocabulary** for filters (and later feed).

### 7.5 Instance

- Onboarding defaults: personal / private community / public community (adjustable later).
- Registration policy, SMTP, feature flags, measurement default for new users (product default metric), soft-limit thresholds.
- Roles: instance admin vs ordinary users; household roles land in V1.2.

### 7.6 Media

- `MediaAsset`: original + variants (cover, thumbnail, step, extras).
- Processing state: `pending → processing → ready | failed`.
- Strip sensitive EXIF (especially GPS) before durable storage.
- Storage **port**: local FS default; S3-compatible optional.

### 7.7 Measurements

- Store quantities **as authored**.
- Per-user display preference: metric / imperial / as-authored.
- Auto-convert only universal pairs; density-based via converter with warnings.

---

## 8. Async worker — normative best practices

Apply to MVP image jobs and future import jobs.

1. **Idempotent handlers** — dedupe/key on `assetId` + `operation` + content hash or generation; safe retries.
2. **Short payloads** — IDs and intent only; never raw image bytes or secrets in the job body.
3. **State machine** — persist `pending → processing → ready | failed`; API exposes state; UI polls (or subscribes later).
4. **Transactional enqueue** — insert upload metadata and enqueue pg-boss job in the same DB transaction when possible.
5. **Retries with backoff** — capped attempts; failed/dead-letter visibility for admins.
6. **Timeouts and memory bounds** — reject oversized uploads before decode; max dimension/pixel budget; compress with quality floors.
7. **Backpressure** — limit worker concurrency per instance; do not unbounded-parallel CPU encodes.
8. **Sync fast-path (optional)** — tiny images may process inline in the API for snappy UX; must write the **same** variant records and states as the worker path.
9. **Observability** — structured logs with `jobId`, `assetId`, duration; queue depth / failure metrics when ops mature.
10. **Authz on read** — media URLs enforce recipe visibility; no guessable long-lived public paths for private assets.
11. **Poison-pill isolation** — one corrupt file must not crash the worker process; catch, mark `failed`, continue.
12. **Versioned pipeline** — store `pipelineVersion` on variants so algorithm changes can reprocess cleanly.

---

## 9. PWA and offline

### MVP (read-only offline)

- Installable PWA; service worker caches app shell.
- Explicit **Keep offline** plus auto-pin of recently opened recipes.
- Persist **schema-versioned recipe snapshots** and required image variants in IndexedDB / Cache Storage.
- Cooking mode may use snapshot when offline.
- Mutations (edit, upload, admin) require network.

### Future offline-first (constraints — do not implement in MVP)

- Treat client snapshots as a **read model**, not source of truth.
- Prefer server-issued IDs (ULID/UUID); avoid irreversible client-only identity schemes that fight sync.
- Keep recipe version numbers / clear revision tokens so a later sync protocol can merge.
- MVP non-goals: offline edits, CRDTs, household conflict resolution.

---

## 10. Search

- Normalised tags, categories, and ingredients for structured filters (including ingredient-based and diet/allergen filters).
- PostgreSQL full-text search on title, description, and tag text.
- Repository port shaped like `SearchRecipesQuery` so a dedicated engine can be introduced at discovery/V3 without rewriting HTTP handlers.
- **No** Meilisearch/Typesense (or similar) in MVP Compose.

---

## 11. Security, privacy, and operations

| Concern | Approach |
| ------- | -------- |
| Auth | Better Auth; provider-independent user IDs; configurable SMTP |
| Authorisation | Server-side visibility, ownership, future household/resource grants |
| Privacy | EXIF GPS strip; private-by-default recipes |
| Accessibility | WCAG 2.2 AA on auth, library, recipe edit, cooking mode |
| Moderation | Report + admin hide/remove + registration lock; docs recommend invite-only for public presets |
| Backup | Instance admin backup/restore in MVP |
| Export | Per-user structured recipe export (JSON bundle + media references) in MVP |
| Soft limits | Meter users / storage bytes; **warn** at thresholds; do not hard-block in-app |
| Managed | One isolated instance per customer; same app image as self-host |

### Export sketch (MVP)

- Zip or tarball: `manifest.json` (schema version, exportedAt, userId) + `recipes/*.json` (full structured recipe including version metadata as needed) + `media/` or media URL/path map.
- Import round-trip is post-MVP; export format should still be versioned for forward compatibility.

---

## 12. Integration: Homa (later milestone)

- Separate accounts; OAuth2/OIDC-style linking.
- Tanoor remains source of truth for recipes and meal-plan data.
- Homa meal plan requires connected Tanoor; disconnect does not delete either side.
- Verify Homa API contract before implementation; Tanoor in-app meal planner ships independently first.

---

## 13. MVP engineering sequence

Documented build order (implementation is a separate plan):

1. Scaffold `tanoor` monorepo from Homa patterns (omit calendar/sync-specific packages).
2. Instance onboarding + Better Auth + admin/user roles.
3. Recipe CRUD + full version snapshots + adapt/attribution.
4. Media upload + worker variants + storage port.
5. Organisation, Postgres search/filters, cooking mode.
6. PWA offline pin + admin backup/restore + per-user export.
7. Harden Compose self-host path toward product success criterion (≤30 minutes docs → first recipe).

---

## 14. Open technical spikes

Resolve during scaffolding or first vertical slices; do not block architecture approval:

1. ~~Exact static asset serving pattern~~ — **Resolved (P1-E00):** the API serves the built web app (`TANOOR_WEB_DIR`) with an SPA fallback, as Homa does; one image runs the API, and the worker with another command. No nginx.
2. Image library on Bun (e.g. sharp) and CPU limits in container.
3. Media URL strategy (signed URLs vs auth-gated streaming).
4. PWA toolkit (Vite PWA plugin vs custom SW).
5. Backup format details (pg_dump + media volume vs logical export).
6. Soft-limit metering storage (instance_settings vs metrics table).

---

## 15. Related documents

| Doc | Role |
| --- | ---- |
| `tanoor-infra` PRODUCT_SPECIFICATION.md | Product requirements and roadmap |
| `tanoor-infra` decisions.md | Architecture decision records |
