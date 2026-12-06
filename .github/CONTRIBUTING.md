# Contributing to Tanoor

Thanks for helping. Bug reports, ideas and pull requests are all welcome. Tanoor is early and built in planned phases, so for anything larger than a fix, open an issue or a discussion first: it may already be planned, or conflict with work in progress.

Looking for somewhere to start? Issues labelled [`good first issue`](https://github.com/arsamsarabi/tanoor/labels/good%20first%20issue) are small and self-contained, and [`help wanted`](https://github.com/arsamsarabi/tanoor/labels/help%20wanted) marks larger ones where help is welcome. Questions go to [Discussions](https://github.com/arsamsarabi/tanoor/discussions).

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Security problems go through the [security policy](SECURITY.md), never a public issue.

## Licence of contributions

Tanoor is licensed under the [GNU AGPL-3.0](../LICENSE). By opening a pull request you agree that your contribution is licensed under the same terms as the rest of the repository.

## Setup

You need [Bun](https://bun.sh) 1.4.3 and Docker.

```sh
bun install
bun run dev    # Postgres, API, worker and Vite in Docker; web on http://localhost:5190
```

To run the apps on your machine with only Postgres in Docker: `cp .env.example .env.local`, then `bun run dev:deps` and `bun run dev:app` (API on :3100, Vite on :5190).

## Before you open a pull request

Run the checks CI runs:

```sh
bun run typecheck
bun run lint           # bun run format fixes formatting
bun run test
bun run build
bun run e2e:smoke      # needs a running stack: BASE_URL, default http://localhost:3000
```

For the smoke test, start the self-host stack (see [quick start](../docs/self-hosting/quick-start.md)) and run `bunx playwright install chromium` once. `PLAYWRIGHT_CHANNEL=chrome` uses an installed Chrome instead. A pre-commit hook formats and lints staged files.

## How the code is organised

Read the playbook for the part you're changing. They describe the layers, naming, testing and review rules:

- [`apps/web/AGENTS.md`](../apps/web/AGENTS.md): the web app
- [`apps/server/AGENTS.md`](../apps/server/AGENTS.md): the API, the worker and the packages

The [architecture](../docs/product/architecture.md) explains the stack and the main designs.

## Pull requests

- Keep them small and about one thing. A large feature can land as several pull requests.
- Branch from `main` and give the branch a descriptive name.
- New behaviour comes with a test that fails without it.
- A change that needs people running Tanoor to do something on upgrade goes under `### Breaking` in the `[Unreleased]` section of [`docs/CHANGELOG.md`](../docs/CHANGELOG.md), with the steps to take.
- UI changes include light and dark screenshots.
- Write commit messages and the pull request description in plain sentences: what changed and why.
- Fill in the pull request template; delete checklist items that don't apply.
