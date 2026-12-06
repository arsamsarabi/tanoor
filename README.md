# Tanoor

A self-hostable recipe book and cooking companion. Licensed under the [GNU AGPL-3.0](./LICENSE).

> Early development: Phase 1 (MVP) is being built. Product and architecture docs live in the `tanoor-infra` repository.

## Layout

| Path | What it is |
| ---- | ---------- |
| `apps/web` | React + Vite web app (shadcn/ui, Tailwind CSS, TanStack Router, i18next) |
| `apps/server` | Hono API; in production it also serves the built web app |
| `apps/worker` | pg-boss job worker |
| `packages/core` | Domain logic and shared logging |
| `packages/db` | Postgres access (Drizzle) |
| `packages/api-client` | Typed API client (from P1-E01) |
| `packages/media` | Media storage and image pipeline (from P1-E03) |
| `deploy/docker` | Dockerfile and Compose files |

## Develop

Needs [Bun](https://bun.sh) 1.4.3 and Docker.

```bash
bun install
bun run dev            # Postgres + API + worker + Vite in Docker; open http://localhost:5190
```

Or run the apps on your machine with only Postgres in Docker:

```bash
cp .env.example .env.local
bun run dev:deps       # Postgres on 127.0.0.1:55435
bun run dev:app        # API on :3100, Vite on :5190, worker
```

Engineering rules live in `apps/web/AGENTS.md` (web) and `apps/server/AGENTS.md` (API, worker, packages).

## Check

```bash
bun run format         # Biome: format and fix
bun run lint           # Biome: check
bun run typecheck
bun run test           # unit tests in every package
bun run build          # web app
bun run e2e:smoke      # Playwright, against a running stack (BASE_URL, default http://localhost:3000)
```

A pre-commit hook formats and lints staged files.

## Self-host

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/docker/.env   # one-time setup
docker compose -f deploy/docker/compose.yaml up -d --build
```

Starts Postgres, the API (serving the web app) and the worker. Open http://localhost:3000 (`TANOOR_PORT` changes the port). `POSTGRES_PASSWORD` is required and must be URL-safe (it goes into `DATABASE_URL`), hence the hex value above.
