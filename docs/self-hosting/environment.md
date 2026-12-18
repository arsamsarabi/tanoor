# Environment variables

Every variable Tanoor reads today. The Compose file reads the four below, plus `TANOOR_URL`, `TANOOR_SMTP_URL`, `TANOOR_MAIL_FROM`, `TANOOR_TURNSTILE_SITE_KEY`, `TANOOR_TURNSTILE_SECRET_KEY`, `TANOOR_REQUIRE_EMAIL_VERIFICATION`, `TANOOR_TRUSTED_PROXY`, `TANOOR_VIEW_COUNTS`, `TANOOR_SOFT_LIMIT_USERS`, `TANOOR_SOFT_LIMIT_STORAGE_GB` and `TANOOR_SETUP_CODE`, from `deploy/docker/.env` (or your shell); the rest are set for you in the image or in the development setup.

## Compose (`deploy/docker/compose.yaml`)

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `POSTGRES_PASSWORD` | Yes | none | Password of the `tanoor` Postgres user, also used to build `DATABASE_URL` for the API and worker. Must be URL-safe (for example `openssl rand -hex 24`). Compose stops with an error if it is unset. |
| `BETTER_AUTH_SECRET` | Yes | none | Signs sessions and email links, at least 32 characters (`openssl rand -hex 32`). Keep it secret and stable: changing it signs everyone out. |
| `TANOOR_PORT` | No | `3000` | Host port the web app and API are published on. The container always listens on 3000. |
| `TANOOR_VERSION` | No | `0.0.0` (image tag `local`) | Build argument that sets the version the image reports in `/api/health` and the OpenAPI document. |

## Server and worker

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | none | Postgres connection URL. The server fails at start if it is missing or not a valid URL; the worker exits if it is unset. Compose sets it for you. |
| `PORT` | No | `3000` | Port the API listens on, 1 to 65535. An empty value counts as unset. |
| `TANOOR_WEB_DIR` | No | unset | Directory of the built web app, relative to the working directory, which the API then serves. The image sets it to `apps/web/dist`. Leave it unset in development, where Vite serves the web app. |
| `BETTER_AUTH_SECRET` | Yes | none | See above. The server fails at start without it. |
| `TANOOR_URL` | Yes | Compose: `http://localhost:${TANOOR_PORT}` | Where people open Tanoor, such as `https://recipes.example.com`. Used for email and invite links and as the trusted origin. |
| `TANOOR_SMTP_URL` | No | unset | SMTP server for account emails, such as `smtp://user:pass@host:587?requireTLS=true` or `smtps://user:pass@host:465`. Set together with `TANOOR_MAIL_FROM`. See [email and accounts](./email-and-accounts.md). |
| `TANOOR_MAIL_FROM` | No | unset | Sender, such as `Tanoor <tanoor@example.com>`. Set together with `TANOOR_SMTP_URL`. |
| `TANOOR_TURNSTILE_SITE_KEY` | No | unset | [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) check on sign-up. Set together with the secret key. Browsers then load a script from Cloudflare on the sign-up pages, and sign-up fails if the server can't reach Cloudflare. |
| `TANOOR_TURNSTILE_SECRET_KEY` | No | unset | The widget's secret key. Keep it with your other secrets. |
| `TANOOR_REQUIRE_EMAIL_VERIFICATION` | No | `true` with email, else `false` | New accounts confirm their address before signing in. `true` without email is a configuration error. |
| `TANOOR_TRUSTED_PROXY` | No | `false` | Set `true` only behind your own reverse proxy that sets `X-Forwarded-For`; sign-in rate limits use the client address. |
| `TANOOR_VIEW_COUNTS` | No | `true` | Count how often shared recipes are read and show it to their owners. Nothing is sent anywhere. `false` stops counting; counts already kept stay. See [view counts](./email-and-accounts.md#view-counts). |
| `TANOOR_CLIENT_IP_HEADER` | No | unset | With `TANOOR_TRUSTED_PROXY`, read the visitor's address from this header, such as `CF-Connecting-IP` behind a Cloudflare Tunnel plus a reverse proxy. Set it only if the outer proxy always overwrites it. |
| `TANOOR_SOFT_LIMIT_USERS` | No | `100` | Accounts at which the admin is warned (from 80 %, and again past it). A warning only: nothing is blocked. `0` turns it off. |
| `TANOOR_SOFT_LIMIT_STORAGE_GB` | No | `10` | Photo storage, in GB, at which the admin is warned (from 80 %). A warning only. `0` turns it off. |
| `TANOOR_SETUP_CODE` | No | random each start | Pins the 4-digit first-run setup code. For automated tests only; never set it on a real instance. |
| `TANOOR_VERSION` | No | `0.0.0` | Version reported by `/api/health` and the OpenAPI document. The image bakes in the build argument above. |

## Calendar apps

Calendar apps sign in at `TANOOR_URL/dav/` with an app password (**Preferences → Calendar**), and feed readers fetch `TANOOR_URL/feeds/<token>.ics`. Behind a reverse proxy:

- Forward `/dav`, `/.well-known/caldav` and `/feeds` with every method (`OPTIONS`, `PROPFIND`, `REPORT`, `PROPPATCH` as well as `GET`, `PUT`, `DELETE`) and the `Authorization`, `Depth`, `If-Match` and `If-None-Match` headers.
- Serve it over HTTPS: the app password travels with every request.
- Set `TANOOR_TRUSTED_PROXY`, or every device shares one address and one person's wrong password can lock out the rest.
- A feed's address is its secret: keep `/feeds/` paths out of the proxy's access log if others can read it.

A device syncs only if it can reach the instance. Google and Outlook fetch feeds from their own servers, so they need a public address.

## Development only

| Variable | Default | What it does |
| --- | --- | --- |
| `TANOOR_API_ORIGIN` | `http://localhost:3100` | Where the Vite dev server proxies `/api` requests to. See `.env.example`. |
