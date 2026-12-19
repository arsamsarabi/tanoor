# Environment variables

Every variable Tanoor reads today. The Compose file reads the four below, plus `TANOOR_URL`, `TANOOR_SMTP_URL`, `TANOOR_MAIL_FROM`, `TANOOR_TURNSTILE_SITE_KEY`, `TANOOR_TURNSTILE_SECRET_KEY`, `TANOOR_REQUIRE_EMAIL_VERIFICATION`, `TANOOR_TRUSTED_PROXY`, `TANOOR_VIEW_COUNTS`, `TANOOR_SOFT_LIMIT_USERS`, `TANOOR_SOFT_LIMIT_STORAGE_GB`, `TANOOR_SETUP_CODE` and the four `TANOOR_OAUTH_*` variables, from `deploy/docker/.env` (or your shell); the rest are set for you in the image or in the development setup.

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
| `TANOOR_RATE_LIMIT_USER` | No | `600` | Requests a minute a signed-in session may make to `/api`. `0` turns this limit off. See [request limits](#request-limits). |
| `TANOOR_RATE_LIMIT_ANON` | No | `120` | Requests a minute one address may make to `/api` when signed out. `0` turns this limit off. |
| `TANOOR_API_TOKENS` | No | `true` | Lets cooks make [API tokens](#api-tokens) in their settings. `false` turns the feature off: none can be made and a token sent to the API is ignored. Tokens already made are kept. |
| `TANOOR_MCP` | No | `true` | The [MCP endpoint](#mcp) at `/api/mcp`. `false` makes it a `404`. It also needs `TANOOR_API_TOKENS`. |
| `TANOOR_OAUTH_GOOGLE_CLIENT_ID` | No | unset | Turns on [Sign in with Google](#sign-in-with-google-and-github). Set together with the secret; an id without its secret is a configuration error. |
| `TANOOR_OAUTH_GOOGLE_CLIENT_SECRET` | No | unset | The Google OAuth client's secret. Keep it with your other secrets. |
| `TANOOR_OAUTH_GITHUB_CLIENT_ID` | No | unset | Turns on [Sign in with GitHub](#sign-in-with-google-and-github). Set together with the secret. |
| `TANOOR_OAUTH_GITHUB_CLIENT_SECRET` | No | unset | The GitHub OAuth app's client secret. |
| `TANOOR_AI_API_KEY` | No | unset | Turns on [AI-assisted import](#ai-assisted-import): an [Anthropic API](https://platform.claude.com) key. Without it the feature is off and hidden. Keep it with your other secrets; it is never logged. |
| `TANOOR_AI_MODEL` | No | `claude-sonnet-5-5` | The Anthropic model used. It must support images and structured outputs. |
| `TANOOR_AI_BASE_URL` | No | `https://api.anthropic.com` | Where the Messages API is. Change it only for a gateway that speaks the same API. |
| `TANOOR_AI_USER_DAILY_LIMIT` | No | `20` | AI imports one account may make in 24 hours. `0` turns this cap off. |
| `TANOOR_AI_DAILY_LIMIT` | No | `500` | AI imports the whole instance may make in 24 hours. `0` turns this cap off. |
| `TANOOR_PASSKEYS` | No | `true` | Sign in with [passkeys](#passkeys). `false` hides them in the sign-in page and Settings and makes the passkey endpoints answer `404`; passkeys already made are kept. |
| `TANOOR_TOKEN_RATE_LIMIT_MINUTE` | No | `120` | Requests a minute one API token may make. `0` turns this limit off. |
| `TANOOR_TOKEN_RATE_LIMIT_DAY` | No | `5000` | Requests a UTC day one API token may make. `0` turns this limit off. |
| `TANOOR_TOKEN_MAX_DAYS` | No | `365` | The longest an API token may live, in days (1 to 3650). Tokens last a year unless the cook picks less. |
| `TANOOR_SOFT_LIMIT_USERS` | No | `100` | Accounts at which the admin is warned (from 80 %, and again past it). A warning only: nothing is blocked. `0` turns it off. |
| `TANOOR_SOFT_LIMIT_STORAGE_GB` | No | `10` | Photo storage, in GB, at which the admin is warned (from 80 %). A warning only. `0` turns it off. |
| `TANOOR_SETUP_CODE` | No | random each start | Pins the 4-digit first-run setup code. For automated tests only; never set it on a real instance. |
| `TANOOR_VERSION` | No | `0.0.0` | Version reported by `/api/health` and the OpenAPI document. The image bakes in the build argument above. |

## Request limits

Everything under `/api` has a baseline limit, on top of the stricter limits some routes keep for themselves (sign-in, search, comments and so on). The health and readiness probes are exempt.

- Signed in: 600 requests a minute per session (`TANOOR_RATE_LIMIT_USER`). Signed out: 120 a minute per address (`TANOOR_RATE_LIMIT_ANON`). `0` switches that one off.
- Photo reads (`/api/media/...`) count in their own bucket, twice the size, so a page full of photos does not use up the main budget.
- Over the limit, the API answers `429` with a `Retry-After` header. Every limited response also carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`.
- Counters live in memory and start again when Tanoor restarts.
- Addresses are only real behind your reverse proxy if you set `TANOOR_TRUSTED_PROXY=true` (and `TANOOR_CLIENT_IP_HEADER=CF-Connecting-IP` behind Cloudflare). Without it every visitor shares the proxy's address, and so one signed-out budget.
- For an outer layer, add [Cloudflare rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/) in front of Tanoor: they stop a flood before it reaches your server.

## API tokens

A cook can let a script or an AI assistant use their account with an API token. A token is a password with fewer permissions: it can do only what its scopes allow, and never more than its owner can. It sees exactly what the owner would see in the web app, so a Private recipe is a `404` to anyone else's token as it is to anyone else.

- **Make one** in **Preferences → Data → API tokens**: name it, pick what it may do and when it expires. The secret (it starts with `tnr_`) is shown once. Tanoor keeps only a SHA-256 of it, so a lost token cannot be shown again; revoke it and make a new one. Each cook can hold 20 live tokens, and must have signed in within the last day to make one.
- **Scopes.** Seven, picked when the token is made. Scopes never imply each other: a token with `recipes:write` cannot read until it also has `recipes:read`. A write still needs the owner's ordinary rights (their recipes, their household's grants, a confirmed email when that is required), so a token never gains power its owner lacks, and loses it when they do.

  | Scope | Lets the token |
  | ----- | -------------- |
  | `recipes:read` | Read recipes (and their version history), search, Explore, family trees, comments, ratings, recipe photos the owner can see, and make a cookbook PDF of them |
  | `recipes:write` | Create and edit the owner's recipes, restore a version, mark an import checked, remix, set who sees a recipe, comment, vote, rate, and upload photos (the same size and type rules as the web app) |
  | `library:read` | Collections, categories, tags, hearts and cooking notes |
  | `library:write` | Change them, and file a recipe under a category and tags |
  | `planner:read` | The meal plan and shopping lists |
  | `planner:write` | Change them, including the pantry |
  | `profile:read` | The owner's name, bio, photo, diets, allergens, measurement and Explore choice. Never email, sessions or account settings |

  Never open to a token, whatever its scopes: the admin pages, backup and restore, exports and account imports, deleting a recipe or the account, sign-in and passwords, API tokens themselves, households (members, invites, grants), the calendar, importing from a web page, reports, follows and blocks, view counting, other cooks' pages, and every change to the profile or preferences. A token that calls one gets `403`.
- **Watching and revoking as the operator.** **Admin → People → API tokens on this Tanoor** lists every token: owner, name, prefix (never the secret), scopes, last use, requests today and this minute, and whether it is live, expired or revoked. **Busiest today** lists the tokens used today, most requests first. **Revoke** stops anyone's token at once. Counts are zero for a limit that is turned off.
- **Use it** with an `Authorization` header:

  ```sh
  curl -H "Authorization: Bearer tnr_..." https://recipes.example.com/api/recipes
  ```

- **Limits.** Each token may make `TANOOR_TOKEN_RATE_LIMIT_MINUTE` requests a minute and `TANOOR_TOKEN_RATE_LIMIT_DAY` a UTC day, counted in Postgres so they survive a restart. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` for the tighter of the two windows, and a `429` adds `Retry-After`. Token requests also count against the baseline `/api` limit in their own bucket, not the owner's session or address. Too many wrong secrets from one address in a minute get a `429` too.
- **Revoking.** Revoking a token, deleting its owner or banning them stops it at once. Backups do not carry tokens: after a restore everyone makes new ones.
- **Outer layer.** [Cloudflare rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/) in front of Tanoor remain the first line against floods; token limits are the second.
- Serve Tanoor over HTTPS: the token travels with every request.
- **For people using tokens**: the [API guide](../api/README.md) and the OpenAPI description at `/api/openapi-tokens.json`. Turning `TANOOR_API_TOKENS` off also turns that document off (it answers `404`).

## MCP

Tanoor can talk to AI assistants over [MCP](https://modelcontextprotocol.io) at `https://recipes.example.com/api/mcp` (Streamable HTTP; there is no stdio server). It signs in with the same [API tokens](#api-tokens) and nothing else: no cookie works. It is a thin layer: each tool makes one call to the normal API with the caller's own token, so scopes, limits and "can this cook see this recipe" are decided by the API exactly as for a `curl` call. `TANOOR_MCP=false` (or `TANOOR_API_TOKENS=false`) turns it off with a `404`.

- **Add it to a client.** Make a token with the scopes you want the assistant to have (`recipes:read` for read-only), then, for Claude Code:

  ```sh
  claude mcp add --transport http tanoor https://recipes.example.com/api/mcp --header "Authorization: Bearer tnr_..."
  ```

  Any client that takes a remote server with headers uses the same three facts (a `.mcp.json` file, for example):

  ```json
  { "mcpServers": { "tanoor": { "type": "http", "url": "https://recipes.example.com/api/mcp", "headers": { "Authorization": "Bearer tnr_..." } } } }
  ```

  For Claude Desktop, which cannot send a custom header to a remote server itself, run it through a bridge such as `npx mcp-remote https://recipes.example.com/api/mcp --header "Authorization:Bearer tnr_..."`. These snippets are the clients' usual forms, written without testing against each client; check the client's own MCP documentation if one does not work.
- **Tools.** A token sees only the tools of the scopes it holds: `tools/list` leaves the others out and calling one is "unknown tool". Each tool makes exactly one API call, so the owner's ordinary rules apply (you cannot edit another cook's recipe, a private recipe is "not found").

  | Scope | Tools |
  | --- | --- |
  | `recipes:read` | `search_recipes` (the owner's library), `explore_recipes`, `get_recipe`, `get_recipe_family_tree`, `get_recipe_engagement` |
  | `recipes:write` | `create_recipe` (always Private), `update_recipe`, `set_recipe_visibility` (anything but Private shows the recipe to others), `remix_recipe`, `add_comment`, `vote_on_recipe`, `rate_recipe` |
  | `library:read` | `list_collections`, `list_categories`, `list_tags`, `get_cooking_note` |
  | `library:write` | `add_to_collection`, `remove_from_collection`, `favourite_recipe`, `unfavourite_recipe`, `set_recipe_labels`, `set_cooking_note` |
  | `planner:read` | `get_meal_plan`, `list_shopping_lists`, `get_shopping_list` |
  | `planner:write` | `add_meal_plan_entry`, `update_meal_plan_entry`, `remove_meal_plan_entry`, `create_shopping_list`, `add_shopping_item`, `shopping_list_from_plan` |
  | `profile:read` | `get_my_profile` |

  There are no tools for deleting a recipe, imports, reports, follows and blocks, households, account data or admin work (their routes stay closed to tokens), and none for uploading photos (a file upload does not fit a tool call; use the API).
- **Limits.** A tool call counts as one request against the token's minute and day limits (`initialize`, `tools/list` and `ping` cost the token nothing). It counts twice against the baseline `/api` bucket, which is also the one the endpoint itself uses. A `429` reaches the assistant as a tool error that says how many seconds to wait. A hidden or private recipe is "not found", the same as over REST.
- **Safety.** Recipe text, comments and imported pages are written by other people. Tanoor returns them as data fields and the tool descriptions say so, but the assistant reading them can still be misled by what they say: give a token only to assistants you trust with that recipe text, and keep tokens short-lived. No tool runs free-form commands. Write tools change data as the token owner: give an assistant write scopes only when you accept that, and note that `set_recipe_visibility` can publish a recipe. Messages are one JSON-RPC message per request (no batches), at most 64 KB.

## AI-assisted import

On the import page, **Import with AI** turns pasted text, a link or a photo of a recipe into a draft, using the [Anthropic API](https://platform.claude.com/docs/en/api/overview). It is **off until you set `TANOOR_AI_API_KEY`**, and hidden for everyone until then. You pay for every use, so Tanoor limits it:

- Each account gets 5 a minute, 1 at a time, `TANOOR_AI_USER_DAILY_LIMIT` (20) in 24 hours, and the whole instance gets `TANOOR_AI_DAILY_LIMIT` (500) in 24 hours. The counters are kept in memory, so a restart resets them.
- Pasted text is limited to 20,000 characters, a fetched page to its first 30,000 characters (2 MB downloaded), and a photo to 10 MB (it is resized and its metadata removed before it is sent).
- Links are fetched the same safe way as ordinary imports: private and internal addresses are refused.
- The model gets no tools and its answer must match a fixed recipe shape, otherwise it is thrown away. The result is always a **Private draft marked "not checked yet"**; nothing is published.
- What a person pastes, links or photographs is sent to Anthropic, and is subject to [Anthropic's terms and privacy policy](https://www.anthropic.com/legal). Tell your people. Photos are not stored by Tanoor. Neither the key, the text nor the model's answer is logged: only the user, the kind of input, the outcome and token counts.
- AI output can be wrong: quantities, times and steps need checking before the recipe is relied on. The import page says so, and the draft stays flagged until its owner marks it as checked.
- API tokens and MCP cannot use it: it is open to signed-in sessions only. `GET /api/instance` has `aiImport: true` when it is on.

## Passkeys

Cooks can add passkeys (a fingerprint, face, device PIN or security key) under **Preferences → Passkeys** and sign in with one from the sign-in page, either with the button or from the browser's autofill on the email field. A passkey signs in exactly like a password: the same session cookie, the same email-confirmation rule, banned accounts are refused, and an invite-only or closed instance still decides who may have an account. A cook who has no password cannot remove their last passkey, so nobody locks themselves out.

- **HTTPS and `TANOOR_URL`.** Browsers only offer passkeys on `https://` pages, or on `localhost`. Tanoor takes the WebAuthn relying party id (the host of `TANOOR_URL`) and the allowed origin (its scheme, host and port) from `TANOOR_URL`. If `TANOOR_URL` does not match the address people open Tanoor at, adding and using passkeys fails. Changing the host later also makes every existing passkey stop working, because a passkey belongs to its host name. Passwords keep working.
- **What is stored.** Per passkey: a public key, a counter, the device type and a name the cook chose. A public key cannot sign anyone in on its own, but passkeys count as credentials: a backup does not include them and restoring a backup removes them, so people add them again.
- **Limits.** Each passkey endpoint is limited per client address (10 sign-in attempts a minute, 20 for the sign-in challenge, 30 for the rest), keyed like the other sign-in limits (see `TANOOR_TRUSTED_PROXY` and `TANOOR_CLIENT_IP_HEADER`).
- **Turning it off.** `TANOOR_PASSKEYS=false`. Deleting an account deletes its passkeys.

## Sign in with Google and GitHub

Set a provider's client id and secret and its "Continue with Google" or "Continue with GitHub" button appears on the sign-in and sign-up pages, and under **Preferences → Profile** for linking. Leave them unset and nothing is shown. Each provider needs both variables; an id without a secret stops Tanoor at start.

1. Create an OAuth client with the provider and register this redirect URI, exactly, using your own `TANOOR_URL`:
   - Google: `https://recipes.example.com/api/auth/callback/google` (Google Cloud console, APIs & Services, Credentials, OAuth client ID, Web application).
   - GitHub: `https://recipes.example.com/api/auth/callback/github` (Settings, Developer settings, OAuth Apps, Authorization callback URL).
2. Set `TANOOR_OAUTH_<PROVIDER>_CLIENT_ID` and `TANOOR_OAUTH_<PROVIDER>_CLIENT_SECRET` and restart. A wrong `TANOOR_URL` makes the provider refuse the redirect.

What Tanoor asks for and keeps:

- **Scopes.** Google: `openid email profile`. GitHub: `user:email` only (enough to read the profile and the verified address). Tanoor never reads anything else from the provider, and it does not keep the provider's access, refresh or ID tokens: they are dropped when the account is linked, so nothing in the database or a backup lets anyone act as the person at the provider.
- **Accounts stay Tanoor's own.** A provider only proves who someone is. A new person gets an ordinary account through the same sign-up path as email: the instance's registration setting applies (an invite-only instance needs an invite link, opened first, then "Continue with Google"; a closed instance turns new people away), household invite codes still work, and the usual sign-up limits and rate limits apply. The Turnstile check is only for the email sign-up form. The first account on an instance (the admin) is always made with an email, a password and the setup code; Google and GitHub can be added afterwards. Banned people cannot sign in this way either, and a provider sign-in makes the same session cookie as a password sign-in.
- **Email addresses.** Tanoor takes the address from the provider only when the provider says it is verified. If it is not, sign-in is refused with a message and no account is made. A provider sign-in is **never linked to an existing account on a guess**: it joins an existing account with the same address only when the provider reports the address as verified **and** that account's own address is confirmed. Otherwise the person signs in with their password and links the provider under **Preferences → Profile**. No provider is trusted by name.
- **Linking and unlinking.** Signed-in people can link Google or GitHub (the provider's address may differ from their account's) and unlink them. The last way to sign in (a password, a passkey or a provider) cannot be removed. An account made through a provider has no password: it signs in with the provider or a passkey, and deleting it needs only a recent sign-in.
- **Limits.** Starting a provider sign-in and returning from one are limited to 20 a minute per address each.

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
