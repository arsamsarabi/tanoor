# Environment variables

Every variable Tanoor reads today. The Compose file takes the first three from `deploy/docker/.env` (or your shell); the rest are set for you in the image or in the development setup.

## Compose (`deploy/docker/compose.yaml`)

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `POSTGRES_PASSWORD` | Yes | none | Password of the `tanoor` Postgres user, also used to build `DATABASE_URL` for the API and worker. Must be URL-safe (for example `openssl rand -hex 24`). Compose stops with an error if it is unset. |
| `TANOOR_PORT` | No | `3000` | Host port the web app and API are published on. The container always listens on 3000. |
| `TANOOR_VERSION` | No | `0.0.0` (image tag `local`) | Build argument that sets the version the image reports in `/api/health` and the OpenAPI document. |

## Server and worker

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | none | Postgres connection URL. The server fails at start if it is missing or not a valid URL; the worker exits if it is unset. Compose sets it for you. |
| `PORT` | No | `3000` | Port the API listens on, 1 to 65535. An empty value counts as unset. |
| `TANOOR_WEB_DIR` | No | unset | Directory of the built web app, relative to the working directory, which the API then serves. The image sets it to `apps/web/dist`. Leave it unset in development, where Vite serves the web app. |
| `TANOOR_VERSION` | No | `0.0.0` | Version reported by `/api/health` and the OpenAPI document. The image bakes in the build argument above. |

## Development only

| Variable | Default | What it does |
| --- | --- | --- |
| `TANOOR_API_ORIGIN` | `http://localhost:3100` | Where the Vite dev server proxies `/api` requests to. See `.env.example`. |
