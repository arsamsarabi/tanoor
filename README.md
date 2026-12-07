# Tanoor

[![License: AGPL-3.0](https://img.shields.io/github/license/arsamsarabi/tanoor)](LICENSE)
[![CI](https://github.com/arsamsarabi/tanoor/actions/workflows/ci.yml/badge.svg)](https://github.com/arsamsarabi/tanoor/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/arsamsarabi/tanoor/badge)](https://scorecard.dev/viewer/?uri=github.com/arsamsarabi/tanoor)

<p>
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#development">Development</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#docs">Docs</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#licence">Licence</a>
</p>

## Overview

Tanoor is a self-hostable recipe book and cooking companion: one Docker Compose stack with the web app and API, a background worker and Postgres.

It is at the very start. Only a landing page and health endpoints exist so far, and the database and API can still change between versions. See [Roadmap](#roadmap) for what is planned.

## Features

Built and on `main` today:

| Area | What you get |
| --- | --- |
| **Web app** | A landing page, built with React, Vite, Tailwind CSS and shadcn/ui |
| **Themes** | Light and dark colour palettes that follow the system setting |
| **Health** | `/api/health` reports the server and its version; `/api/ready` succeeds once the database answers |
| **Self-hosting** | One Docker Compose stack: Postgres, the API (which also serves the web app) and the worker |

## Quick start

You need Docker with the Compose plugin. There is no published image yet, so Compose builds it from this repository.

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/docker/.env   # one-time setup
docker compose -f deploy/docker/compose.yaml up -d --build
```

Open <http://localhost:3000>. `POSTGRES_PASSWORD` is required and must be URL-safe (it goes into `DATABASE_URL`), hence the hex value. Set `TANOOR_PORT` to change the port. The full guide is in [Quick start](docs/self-hosting/quick-start.md).

## Configuration

Settings come from environment variables. Only `POSTGRES_PASSWORD` is required for the Compose stack; `TANOOR_PORT` picks the host port. Every variable, its default and whether it is required is in [Environment variables](docs/self-hosting/environment.md).

## Development

Needs [Bun](https://bun.sh) 1.4.3 and Docker.

```sh
bun install
bun run dev            # Postgres + API + worker + Vite in Docker; open http://localhost:5190
```

Or run the apps on your machine with only Postgres in Docker:

```sh
cp .env.example .env.local
bun run dev:deps       # Postgres on 127.0.0.1:55435
bun run dev:app        # API on :3100, Vite on :5190, worker
```

Checks:

```sh
bun run format         # Biome: format and fix
bun run lint           # Biome: check
bun run typecheck
bun run test           # unit tests in every package
bun run build          # web app
bun run e2e:smoke      # Playwright, against a running stack (BASE_URL, default http://localhost:3000)
bun run e2e:onboarding # Playwright first-run flow; needs a fresh stack started with TANOOR_SETUP_CODE=4242
bun run e2e:recipes    # Playwright recipe flows with axe; run after e2e:onboarding on the same stack
```

A pre-commit hook formats and lints staged files. Engineering rules live in [`apps/web/AGENTS.md`](apps/web/AGENTS.md) (web) and [`apps/server/AGENTS.md`](apps/server/AGENTS.md) (API, worker, packages).

## Architecture

A Bun monorepo:

| Path | What it is |
| ---- | ---------- |
| `apps/web` | React + Vite web app (shadcn/ui, Tailwind CSS, TanStack Router, i18next) |
| `apps/server` | Hono API; in production it also serves the built web app |
| `apps/worker` | pg-boss job worker |
| `packages/core` | Domain logic and shared logging |
| `packages/db` | Postgres access (Drizzle) |
| `packages/api-client` | Typed API client |
| `packages/media` | Media storage and image pipeline |
| `deploy/docker` | Dockerfile and Compose files |

See [Architecture](docs/product/architecture.md) for the stack and the main designs.

## Security notes

- Keep `POSTGRES_PASSWORD` secret and strong, and don't publish the Postgres port.
- Put a reverse proxy with HTTPS in front of the API if you expose it beyond your own machine.
- The web app loads its fonts (Chillax and Synonym) from Fontshare's servers (`api.fontshare.com`, `cdn.fontshare.com`), because their licence doesn't allow bundling them. Browsers using Tanoor therefore contact Fontshare, and fall back to system fonts if it's blocked or offline. A reverse-proxy Content-Security-Policy must allow `https://api.fontshare.com` in `style-src` and `https://cdn.fontshare.com` in `font-src`.
- Report vulnerabilities privately through GitHub, following the [security policy](.github/SECURITY.md). Please don't open a public issue.

## Docs

The [docs index](docs/README.md) lists everything:

- [Quick start](docs/self-hosting/quick-start.md)
- [Environment variables](docs/self-hosting/environment.md)
- [Architecture](docs/product/architecture.md)
- [Changelog](docs/CHANGELOG.md)

## Screenshots

None yet.

The sign-in page in light and dark mode:

| Light | Dark |
| --- | --- |
| ![Tanoor sign-in page in light mode](docs/images/sign-in-light.png) | ![Tanoor sign-in page in dark mode](docs/images/sign-in-dark.png) |

## Roadmap

Planned, not built yet:

- A personal recipe book: add, edit, search and organise recipes
- A cooking mode for following a recipe step by step
- An installable app (PWA)
- Image handling for recipe photos
- Multiple users on one instance

The pinned [Roadmap and feedback](https://github.com/arsamsarabi/tanoor/discussions/9) discussion has more detail. Share what you'd use Tanoor for there.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING](.github/CONTRIBUTING.md) first, and follow the [code of conduct](.github/CODE_OF_CONDUCT.md). Questions go to [Discussions](https://github.com/arsamsarabi/tanoor/discussions).

## Licence

Tanoor is licensed under the [GNU AGPL-3.0](LICENSE).
