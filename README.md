<p align="center">
  <img src="apps/web/public/images/light/icons/bg/icon-192.png" alt="Tanoor" width="96" />
</p>

<h1 align="center">Tanoor</h1>

<p align="center">
  <strong>A self-hostable recipe book — early days.</strong><br />
  Accounts, a personal library, and recipe editing are on <code>main</code>. The product and the UI are still rough; expect change between versions.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square" alt="AGPL-3.0" /></a>
  <a href="https://github.com/arsamsarabi/tanoor/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/arsamsarabi/tanoor/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/arsamsarabi/tanoor"><img src="https://api.scorecard.dev/projects/github.com/arsamsarabi/tanoor/badge?style=flat-square" alt="OpenSSF Scorecard" /></a>
  <a href="deploy/docker/compose.yaml"><img src="https://img.shields.io/badge/deploy-Docker%20Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#development">Development</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#docs">Docs</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#licence">Licence</a>
</p>

<p align="center">
  <a href="https://tanoor.app">tanoor.app</a>
</p>

<details>
<summary><strong>AI-assisted development</strong></summary>

<br />

Development used AI tooling under staff-engineer supervision (~20 years experience, 13 commercial). Architecture, logic, CI/CD, tests, and coverage were reviewed by the maintainer. AI accelerated implementation; technical decisions and review remained human-owned.

</details>

---

## Overview

Tanoor is a recipe book you run yourself: one Docker Compose stack with the web app and API, a background worker and Postgres.

It is **very early**. First-run setup, accounts, and a personal recipe library (create, edit, history) are on `main`, but the UI is not polished and the database and API can still change between versions. See [Roadmap](#roadmap).

---

## Features

Built and on `main` today:

| Area | What you get |
| --- | --- |
| **Accounts** | First-run setup code, sign-up, sign-in, email confirmation and password reset |
| **Recipes** | Personal library: add, edit, view and keep version history |
| **Web app** | React, Vite, Tailwind CSS and shadcn/ui — functional, not yet pretty |
| **Themes** | Light and dark colour palettes that follow the system setting |
| **Health** | `/api/health` reports the server and its version; `/api/ready` succeeds once the database answers |
| **Self-hosting** | One Docker Compose stack: Postgres, the API (which also serves the web app) and the worker |

---

## Quick start

You need Docker with the Compose plugin. Compose pulls the published image, `ghcr.io/arsamsarabi/tanoor`, for amd64 and arm64.

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/docker/.env   # one-time setup
# Also set BETTER_AUTH_SECRET=$(openssl rand -hex 32) in that file
echo "TANOOR_VERSION=0.1.0" >> deploy/docker/.env
docker compose -f deploy/docker/compose.yaml up -d
```

Open <http://localhost:3000>. `POSTGRES_PASSWORD` is required and must be URL-safe (it goes into `DATABASE_URL`), hence the hex value. Set `TANOOR_PORT` to change the port. The step-by-step guide, from zero to your first recipe in about 30 minutes, is [From zero to your first recipe](docs/self-hosting/thirty-minutes.md).

## Configuration

Settings come from environment variables. `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET` are required for the Compose stack; `TANOOR_PORT` picks the host port. Every variable, its default and whether it is required is in [Environment variables](docs/self-hosting/environment.md).

## Backup and restore

The admin can download one file with the whole instance from **Admin, Instance**, under Backup and restore. It is a `.tar.gz` holding every account (with its password hash), every recipe including private ones and its version history, the settings and every photo file. The media volume is inside the archive, so you need no `pg_dump` and no volume copy. Sessions and invite links are not saved. The file is not encrypted: keep it as safely as you would a password file.

To restore, choose the file under Restore from a backup, read the warning and type `RESTORE`. Tanoor checks the whole file first (format, version, a checksum for every entry, every row) and only then replaces the instance in one step, so a bad file changes nothing. Everyone is signed out afterwards, including you. A backup restores only into the same Tanoor version.

To move to a new host: start the new Tanoor on the same version, finish first-run setup (this makes its admin account), then restore the backup there and sign in with your old password.

Each user can also export their own recipes and photos from Preferences, and import such an export again, on this Tanoor or another. The [export format](docs/product/export-format.md) is documented.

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
bun run e2e:organisation # Playwright Explore, search, favourites and collections with axe; run after e2e:onboarding on the same stack
bun run e2e:lists      # Playwright shopping lists on a phone-sized screen, with axe; run after e2e:onboarding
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

- Keep `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET` secret and strong, and don't publish the Postgres port.
- Put a reverse proxy with HTTPS in front of the API if you expose it beyond your own machine.
- The web app bundles its fonts (Newsreader and Inter, SIL Open Font Licence), so browsers make no requests to a font service and the fonts work offline.
- Report vulnerabilities privately through GitHub, following the [security policy](.github/SECURITY.md). Please don't open a public issue.

## Docs

The [docs index](docs/README.md) lists everything:

- [Quick start](docs/self-hosting/quick-start.md)
- [Environment variables](docs/self-hosting/environment.md)
- [Architecture](docs/product/architecture.md)
- [Export format](docs/product/export-format.md)
- [Changelog](docs/CHANGELOG.md)

## Screenshots

Early UI — expect this to change.

<table>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/recipes-dark.webp" />
        <img src="docs/media/screenshots/recipes-light.webp" alt="Recipe library" />
      </picture>
      <p><strong>Library</strong><br /><sub>Personal recipes on a simple grid</sub></p>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/screenshots/recipe-detail-dark.webp" />
        <img src="docs/media/screenshots/recipe-detail-light.webp" alt="Recipe detail" />
      </picture>
      <p><strong>Recipe</strong><br /><sub>Ingredients, steps and metadata</sub></p>
    </td>
  </tr>
</table>

## Roadmap

Still ahead (not ranked):

- Cooking mode for following a recipe step by step
- An installable app (PWA)
- Image handling for recipe photos
- Search and richer organisation
- Multiple users / households on one instance

The pinned [Roadmap and feedback](https://github.com/arsamsarabi/tanoor/discussions/9) discussion has more detail. Share what you'd use Tanoor for there.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING](.github/CONTRIBUTING.md) first, and follow the [code of conduct](.github/CODE_OF_CONDUCT.md). Questions go to [Discussions](https://github.com/arsamsarabi/tanoor/discussions).

## Also by Arsam

Other self-hostable apps by the same author.

<table>
  <tr>
    <td width="460" valign="top">
      <a href="https://github.com/arsamsarabi/linkdean">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/arsamsarabi/linkdean/main/docs/media/screenshots/library-grid-dark.webp" />
          <img src="https://raw.githubusercontent.com/arsamsarabi/linkdean/main/docs/media/screenshots/library-grid-light.webp" alt="Linkdean library" width="460" />
        </picture>
      </a>
      <h3><a href="https://github.com/arsamsarabi/linkdean"><img src="https://raw.githubusercontent.com/arsamsarabi/linkdean/main/apps/web/public/icon-192.png" alt="" width="32" height="32" align="absmiddle" /></a>&nbsp;<a href="https://github.com/arsamsarabi/linkdean">Linkdean</a></h3>
      <p>A self-hostable bookmark manager. Nested folders, encrypted vaults, full-text search, import and export, and sharing on the same instance.</p>
      <p><a href="https://linkdean.app">linkdean.app</a> · <a href="https://github.com/arsamsarabi/linkdean">GitHub</a></p>
    </td>
    <td width="460" valign="top">
      <a href="https://github.com/arsamsarabi/homa">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/arsamsarabi/homa/main/docs/media/screenshots/week-dark.webp" />
          <img src="https://raw.githubusercontent.com/arsamsarabi/homa/main/docs/media/screenshots/week-light.webp" alt="Homa week view" width="460" />
        </picture>
      </a>
      <h3><a href="https://github.com/arsamsarabi/homa"><img src="https://raw.githubusercontent.com/arsamsarabi/homa/main/apps/web/public/icon-192.png" alt="" width="32" height="32" align="absmiddle" /></a>&nbsp;<a href="https://github.com/arsamsarabi/homa">Homa</a></h3>
      <p>A self-hostable calendar on one timeline. Two-way sync with CalDAV, Google and Microsoft, Jalali dates, English and Farsi.</p>
      <p><a href="https://homa.day">homa.day</a> · <a href="https://github.com/arsamsarabi/homa">GitHub</a></p>
    </td>
  </tr>
</table>

## Licence

Tanoor is licensed under the [GNU AGPL-3.0](LICENSE).
