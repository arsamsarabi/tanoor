# Tanoor — Architecture

**Status:** Approved for MVP scaffolding  
**Last updated:** 2026-12-06  
**Product input:** `tanoor-infra` PRODUCT_SPECIFICATION.md  
**Decision log:** `tanoor-infra` decisions.md

This document is the engineering source of truth for stack, topology, domain shape, and non-negotiable implementation practices. It does **not** replace the product roadmap; it constrains how that roadmap is built.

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
| **`tanoor-infra`** | Product docs and decision records, brand, public site/docs (later), OpenTofu / managed provisioning (later), ops runbooks |

This file is the only copy of the architecture and lives in `tanoor`. Product docs and decision records live in `tanoor-infra`.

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
| `apps/worker` | pg-boss consumers: image variants and URL import (public addresses only, checked on every redirect hop; no downloads of third-party images). The address-checking fetcher lives in `@tanoor/core/safe-fetch`, shared with the API's AI import (text, link or photo to a Private draft in one request; off without `TANOOR_AI_API_KEY`) |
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

### 5.1 Web shell (`apps/web`)

How the signed-in app is put together. The look and the rules for each piece are in the [design guide](../design/guide.md).

- **Header and user menu** (`components/app-header.tsx`, `user-menu.tsx`): the logo and instance name on the start side, the account menu (Preferences, Admin for admins, Sign out) on the end. Signed out, a Sign in link instead. No navigation lives here.
- **Dock** (`components/app-dock.tsx` on `smoothui/dock`): Library, Explore, Converter and + New, for signed-in cooks. The root route hides it on setup and the account pages (`NO_DOCK` in `routes/__root.tsx`: sign in, sign up, forgot and reset password, verify email) and pads the content so it never covers the last item.
- **Page layout** (`components/page.tsx`): the gutter, the H1 and the gap below it, in three widths (reading, recipe, grid). Account pages use `AuthCard` instead.
- **States kit**: `ContentSkeleton` for loading, `EmptyState`, `LoadError` with Try again, `FormError` for inline errors, and Sonner toasts above the dock. `/styleguide` shows each one.
- **Motion loading:** the root wraps the app in `LazyMotion` (strict) with `MotionConfig reducedMotion="user"`, and loads Motion's features after first render. Use `m.*`, never `motion.*`; the dock and the toaster are lazy chunks too, so Motion stays out of the first bundle.
- **Direction:** a Radix `Direction.Provider` follows `<html dir>` (`useDocumentDirection`), so menus, tabs, the dock and the share sheet's side mirror in right-to-left languages. Styles use logical utilities.
- **Styleguide route** (`/styleguide`): every token and component in the current palette. It ships in every build so CI can check it against the production image, but nothing links to it and it sends `noindex`.

---

## 6. API style

- Hono routes with Zod schemas and OpenAPI generation (Homa pattern).
- Version via URL or explicit compatibility policy documented at first public API; prefer additive changes.
- Session/cookie auth via Better Auth for the web app; design so OAuth2/OIDC **as a provider** for Homa linking is possible later without password sharing.
- Errors: stable machine-readable codes from `packages/core` where practical.

---

## 7. Domain model

### 7.1 Recipes and versions

- **`RecipeDocument`** (`packages/core/src/recipes/document.ts`) is the recipe's content in schema.org shape (ADR-008): name, description, cover (`image`), ingredient sections, instruction sections, yield, prep/cook/total time (ISO 8601), cuisine, diets, allergens, difficulty, notes, source. The `recipes` row stores it as columns, each version stores it as JSON, and an adaptation starts as a copy of it.
- **`recipes`**: current live state (authoritative for reads/cooking when online), plus owner, `visibility`, `version`, lineage columns and `date_created` / `date_modified` / `date_published`.
- **`recipe_versions`**: append-only; each row stores a **full JSON snapshot** (with a `schemaVersion`), the fields that changed, the editor, a timestamp and the version number, unique per recipe. A database trigger refuses updates (migration `0002`), and no route or repository function changes a version.
- Creating a recipe writes v1. An edit locks the row, compares documents, and when anything changed updates the row and inserts version n+1 in **one transaction**; a save that changes nothing writes nothing. An edit carries the version it started from: a stale one gets 409. Visibility changes are not versions.
- History (owner only) lists versions newest first with their changed fields and shows each read-only snapshot. No side-by-side diff in Phase 1.
- Delete is a hard delete; versions go with the recipe.
- **Restore** (V1.1+): write snapshot contents back to the live recipe **and** insert a new version (never rewrite or delete history).

### 7.2 Lineage (adaptations)

- **Bookmark / save to collection** ≠ new recipe.
- **Adaptation** (`POST /recipes/{id}/adaptations`, any recipe the user can read, their own included): a new Private recipe with its own v1 that copies the whole document except the cover, and records `parent_recipe_id` and `adapted_from_version_id`. These columns have no foreign keys on purpose, so the link outlives a deleted original ("no longer available").
- Adaptation has independent owner, ingredients, steps, media, metadata.
- Parent is never mutated by adaptations; parent edits do not mutate existing adaptations.
- Multi-generation links are first-class (`parent_recipe_id` chain).
- The API returns `isBasedOn.recipe` (id, name, author) only when core's `canLinkOriginal` allows it: the original is Public or the viewer owns it. Otherwise it is `null`, so neither a Private name nor an Unlisted link leaks. JSON-LD's `isBasedOn` URL follows the same rule.
- **Family tree** (`GET /lineage/recipes/{id}`, open to signed-out visitors like views and engagement): the recipe's ancestors (up to 20) and its adaptations (up to 6 generations), at most 200 recipes, found with a recursive CTE in `packages/db/src/repo/lineage.ts`. The recipe itself must pass `canRead` (else 404). Every other recipe is listed by the `canLinkOriginal` rule, not `canRead`: Public, the viewer's own, or reached by a grant or a follow. So an Unlisted recipe's secret link never appears in someone else's tree, and an admin-hidden one is for its owner only. A recipe the viewer may not see leaves no trace: it is dropped, and its readable adaptations hang off the nearest readable recipe above them as ordinary adaptations. Only readable recipes count toward the caps and `truncated`, and no counts are returned. Link previews do not carry lineage.
- UI: Adapt + “Adapted from …” attribution on the recipe page, and a **Family tree** view at `/recipes/{id}/family`, linked from the recipe page when there is something to show.

### 7.3 Visibility and authz

- `private` | `unlisted` | `public`; every new recipe starts Private.
- **Household grants** are the one other way in. `canRead` takes whether a grant reaches the viewer, and one SQL predicate (`grantedTo`, `packages/db/src/repo/grants.ts`) answers that for single reads, lists, search scopes and photos. See 7.5a.
- Rules live in core (`packages/core/src/recipes/visibility.ts`): `canRead` (Private: owner, or a household grant; Unlisted and Public: anyone, signed out too), `isListedOn` (library: own recipes; Explore and search: Public only), `canLinkOriginal` (7.2).
- An unreadable recipe, or a change to someone else's, answers **404, never 403**. Edit, delete, visibility and history are owner only.
- Unlisted is the plain `/recipes/{id}` URL with `noindex`; revoking it means making the recipe Private. `date_published` is set each time a recipe becomes Public.
- A cover image is not required to share: a recipe without one shows the placeholder.
- **All checks server-side**; UI hiding is not security.
- Shopping lists: `shoppingListActions` (`packages/core/src/shopping`) decides who may view, edit (items) or manage (rename, delete) a list: its owner everything, and through a household grant (`resource_grants`) owners, admins and members view and change items while viewers only view. Rename, delete and sharing stay with the list owner; a grant works only while that owner is a member. A list you may not view answers 404.
- Pantry: a shopping list of `kind` `pantry`, at most one a user (`PUT /api/pantry` makes it), with the same grants and roles. Its items may also have an expiry date, a location, notes and a photo (columns a `list` refuses); it cannot be renamed or deleted and does not count towards the 50 lists. The server sets `onHand` on unticked list items that match (`onHandMatcher`, `packages/core/src/shopping`) anything in a pantry the viewer may view. Matching is whole names and simple English plurals only, since a false match makes someone not buy what they need. `onHandExpires` is the latest date among the matches (null if any has none); the web decides whether it has passed, by the viewer's day. A pantry photo is readable by whoever may view the pantry and counts as a reference for the media sweep. Nothing is removed from a list.
- Lists from the plan: `POST /api/shopping-lists/from-plan` makes a new list, in one transaction, from the recipes on the caller's meals in a range of at most 62 days. Only recipes the planner would link for that caller are loaded (`linkedRecipes`), so a household plan never gives away a recipe's ingredients. Amounts are scaled to the meal's servings and merged by `mergeIngredients` (`packages/core/src/shopping`): same name by the pantry's rule and same kind of measure, never across mass and volume or metric and US. Pantry matches (`pantryMatcher`) and optional ingredients are left off and returned by name, a pantry match with the latest matching date (`expires`, as `onHandExpires`). A list's aisle headings are guessed from item names (`aisleOf`) and not stored.
- Future: Followers / Subscribers (instance feature flag for subscriptions).

### 7.4 Organisation

- Categories, collections (M2M), tags—kept conceptually separate.
- Favourites; structured diet styles + allergens on recipes.
- User profile preferences use the **same vocabulary** for filters (and later feed).

### 7.5 Instance

- Onboarding defaults: personal / private community / public community (adjustable later).
- Registration policy, SMTP, feature flags, measurement default for new users (product default metric), soft-limit thresholds.
- Roles: instance admin vs ordinary users; households have their own (7.5a).

### 7.5a Households and grants (V1.2)

- A **household** is a schema.org `Organization`; a membership is an `OrganizationRole` whose `roleName` is `owner`, `admin`, `member` or `viewer`. A user may be in several. Joining shares nothing.
- A **grant** is a `DigitalDocumentPermission`: one recipe or collection shared with one household. `resource_grants` has one nullable foreign key per shareable type, so deleting the resource deletes its grants.
- Each role has a default `permissionType` per resource type (read, for both today); a grant stores per-role overrides (`none`, `ReadPermission`, and for collections `WritePermission`: add and remove recipes). Grants add up: the strongest wins, with one exception: within a household a recipe's own grant decides, so its `none` is not undone by a shared collection that holds it. `none` never makes a Public or Unlisted recipe private.
- Sharing a collection offers **view** (the default) or **add**, which gives owners, admins and members `WritePermission`. Write means curate: add recipes, and take any of them out.
- Someone with write on a shared collection adds recipes they can read, never the owner's own.
- A grant conveys only what its resource's owner owns, and only while that owner is a member. A collection grant conveys the owner's own recipes in it. In someone else's collection, a third cook's recipe shows only when Public, the viewer's own or granted to them.
- Only the owner creates, changes or revokes a grant. Leaving, removal or becoming a viewer drops that person's grants; unused invites go with the role.
- A household never loses its last owner: the owner cannot leave or be demoted, and deleting their account hands it to the longest-standing admin, else member, else viewer. A household with nobody else in it is deleted.
- A household holds 50 people; joining by code is refused when full, at sign-up too.
- **Invites** are one single-use code (60 bits, stored hashed, 7 days), handed over or emailed as a link when a mailer is configured. On an invite-only instance, a code the instance admin made also admits the sign-up.

### 7.6 Media

- `MediaAsset`: the stored original plus variants (`thumb` 480 px, `display` 1600 px, WebP). A recipe uses photos as its cover (`image`), a step's `image` and an ordered `gallery` (up to 12), all ids in the version snapshot.
- The browser crops and uploads; the API checks the format by content (JPEG, PNG, WebP, AVIF), refuses over 40 MP before decoding, rotates upright, scales to at most 3200 px and stores WebP q90 with no metadata (EXIF, GPS gone) before anything is durable.
- Processing state: `pending → processing → ready | failed`; the worker makes the variants (retries 2, concurrency 2). No sync fast-path.
- A photo belongs to its uploader and attaches to one recipe on save; one left unattached for 24 h is swept daily.
- Storage **port**: local FS (`TANOOR_MEDIA_DIR`, the `media` volume) default; S3-compatible optional.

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
- Import round-trip: `POST /api/me/import` reads the bundle back ([export-format.md](./export-format.md#re-import)); the format is versioned.

---

## 12. Calendar connections

Nothing is Homa-specific: Homa connects like any calendar app. Meal plans stay in Tanoor.

- **CalDAV** at `/dav` (found from `/.well-known/caldav`): "My meals" and one calendar per household, read-only for viewers, with the same rules as the web (`mealPlanActions`). HTTP Basic with the account's email and an app password, which opens `/dav` only. The protocol handler (`apps/server/src/calendar/protocol`) sees a store interface only.
- **ICS feed** at `/feeds/<token>.ics`: read-only, off by default, one secret address per person, in UTC.
- App passwords and feed tokens are stored as SHA-256 hashes. A password change or reset revokes them.
- A change log (`meal_plan_changes`, written by triggers) gives each event its ETag and each calendar its sync token and deletions.
- A household calendar is one object for every member, so it links only Public recipes.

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
2. ~~Image library on Bun~~ — **Resolved (P1-E03):** sharp 0.35.6 (libvips 8.18.8) runs under Bun 1.4.3 on macOS and in the Alpine image on arm64 and amd64, from its prebuilt musl binaries; no extra system packages. CPU is bounded by worker concurrency (2), not container limits.
3. ~~Media URL strategy~~ — **Resolved (P1-E03):** auth-gated streaming through the API, `/api/media/{id}/{thumb|display}`. The uploader can always read it; anyone else only when they can read a recipe whose current version uses it, else 404. `Cache-Control` is `public, max-age=31536000, immutable` for Public recipes and `private` otherwise (variant files are immutable: a new pipeline version gets a new key). No signed URLs.
4. PWA toolkit (Vite PWA plugin vs custom SW).
5. Backup format details (pg_dump + media volume vs logical export). Whatever is chosen must take the `media` volume with the database: photo ids live in recipe snapshots, the files only on the volume.
6. Soft-limit metering storage (instance_settings vs metrics table).

---

## 15. Related documents

| Doc | Role |
| --- | ---- |
| `tanoor-infra` PRODUCT_SPECIFICATION.md | Product requirements and roadmap |
| `tanoor-infra` decisions.md | Architecture decision records |
