# Changelog

Changes go under `[Unreleased]`. Every release moves them into a new `## [x.y.z] - YYYY-MM-DD` section. Changes that need people running Tanoor to do something on upgrade go under `### Breaking`, with the steps to take.

## [Unreleased]

### Changed

- Branded emails: confirmation, password reset and household invitation mails now use one Tanoor design (a table layout that works in mail clients, with a dark-mode variant and a plain-text twin) and carry your instance's name. They are built in, not editable in Admin. `bun run mail:preview` in `apps/server` renders them to files without sending. See [the emails Tanoor sends](./self-hosting/email-and-accounts.md#the-emails-tanoor-sends).
- "Adapt" is now **Remix** everywhere you read it: the recipe button, the credit ("Remixed from"), the Most remixed sort and the family tree. Nothing changes in your data or in the API.

### Added

- MCP write tools: an assistant can now create, update, publish, remix, comment on, vote on and rate recipes, manage collections, favourites, labels and cooking notes, plan meals and make shopping lists, each tool needing the matching scope. `tools/list` shows a token only the tools its scopes allow, every tool still goes through the normal API (so owner rules and per-token limits apply), and nothing that stays session-only (deleting, imports, reports, follows, account, admin) or uploads photos is offered. Read tools were added for collections, categories, tags, cooking notes, the meal plan, shopping lists and your profile. See [MCP](./self-hosting/environment.md#mcp).
- Sign in with Google or GitHub: set `TANOOR_OAUTH_GOOGLE_CLIENT_ID`/`_SECRET` and/or `TANOOR_OAUTH_GITHUB_CLIENT_ID`/`_SECRET` and the sign-in and sign-up pages offer "Continue with ...". Register `TANOOR_URL/api/auth/callback/google` (or `/github`) with the provider. New people go through the normal sign-up rules (invite-only, closed, household codes). The email is used only when the provider has verified it, an existing account is linked only when both the provider's and the account's address are verified, and no provider tokens are kept. Under **Preferences → Profile** you can link and unlink providers; the last way to sign in cannot be removed, and an account without a password can be deleted without one. The public instance info lists the enabled providers (`socialProviders`). See [Sign in with Google and GitHub](./self-hosting/environment.md#sign-in-with-google-and-github).
- Passkeys: add, name and remove passkeys under **Preferences → Passkeys**, and sign in with one from the sign-in page (a button, and autofill on the email field where the browser supports it). A passkey sign-in is a normal session: the same email-confirmation, ban and invite rules apply, and the last way to sign in cannot be removed. Needs HTTPS (or localhost) and a `TANOOR_URL` that matches the address people use. `TANOOR_PASSKEYS=false` turns it off. Backups do not carry passkeys and a restore clears them. A new database migration adds the `passkeys` table. See [Passkeys](./self-hosting/environment.md#passkeys).
- A published description of the API for tokens: `GET /api/openapi-tokens.json` (no sign-in, cacheable) lists only what a token may call, with the scope each operation needs, the bearer scheme, the `401`/`403`/`429` answers and the rate-limit headers. Its own version (API 1.0.0) is separate from Tanoor's. `TANOOR_API_TOKENS=false` turns it off. New [API guide](./api/README.md).
- MCP: AI assistants can read your recipes over MCP at `/api/mcp`, signed in with an API token (`recipes:read`). Five read-only tools: search your recipes, explore shared recipes, get a recipe, its family tree, and its votes and comments. Every tool call goes through the normal API, so scopes, limits and who may see which recipe are unchanged. `TANOOR_MCP=false` turns it off. See [MCP](./self-hosting/environment.md#mcp).
- API tokens: under **Preferences → Data**, make a token to let a script or an AI assistant read your recipes with `Authorization: Bearer tnr_...`. The secret is shown once and stored only as a hash; a token expires after a year by default, can be revoked at once, and you can hold 20. Only the `recipes:read` scope exists so far (recipes, search, Explore, family trees, comments, ratings and photos you can read); every other route is closed to tokens. Each token is limited to 120 requests a minute and 5,000 a day, counted in Postgres, with `RateLimit-*` and `Retry-After` headers. `TANOOR_API_TOKENS`, `TANOOR_TOKEN_RATE_LIMIT_MINUTE`, `TANOOR_TOKEN_RATE_LIMIT_DAY` and `TANOOR_TOKEN_MAX_DAYS` change it. Backups do not carry tokens. See [API tokens](./self-hosting/environment.md#api-tokens).
- API tokens can now be given all seven scopes, not just `recipes:read`: `recipes:write`, `library:read`, `library:write`, `planner:read`, `planner:write` and `profile:read`. Scopes do not imply each other, a token never has more power than its owner, and the account, admin, backup, households, calendar, imports, deleting, reports and the social graph stay closed to tokens. The token dialog groups the scopes as Read and Write and warns that write scopes change data. Admins get **API tokens on this Tanoor** under Admin → People: every token with its owner, scopes, last use and requests today, a **Busiest today** view, and a revoke button. See [API tokens](./self-hosting/environment.md#api-tokens).
- API tokens: under **Preferences → Data**, make a token to let a script or an AI assistant read your recipes with `Authorization: Bearer tnr_...`. The secret is shown once and stored only as a hash; a token expires after a year by default, can be revoked at once, and you can hold 20. The first scope is `recipes:read` (recipes, search, Explore, family trees, comments, ratings and photos you can read). Each token is limited to 120 requests a minute and 5,000 a day, counted in Postgres, with `RateLimit-*` and `Retry-After` headers. `TANOOR_API_TOKENS`, `TANOOR_TOKEN_RATE_LIMIT_MINUTE`, `TANOOR_TOKEN_RATE_LIMIT_DAY` and `TANOOR_TOKEN_MAX_DAYS` change it. Backups do not carry tokens. See [API tokens](./self-hosting/environment.md#api-tokens).
- A baseline request limit on the whole API: 600 requests a minute per signed-in session, 120 a minute per address when signed out, with photo reads counted separately and the health probes exempt. Over the limit the API answers `429` with `Retry-After` and `RateLimit-*` headers. `TANOOR_RATE_LIMIT_USER` and `TANOOR_RATE_LIMIT_ANON` change them (`0` turns one off). See [request limits](./self-hosting/environment.md#request-limits).
- Explore's **Show** filter gains **Remixes of mine**: Public recipes other cooks remixed from one of your own and shared. It needs no social switch.
- Explore has a **Show** choice beside the filters and sorts: Everyone (the default), Following (Public and Followers recipes from the cooks you follow, newest first; needs the social switch) and Hearted (Public recipes you hearted). Your choice is saved. A new **Popular lately** sort ranks recipes by hearts in the last 14 days and works with every Show value and filter. Diet prefer, hide and warn on the feed is not part of this change.
- Family tree for a recipe: from its page, **See the family tree** shows the recipes it was adapted from and every adaptation of it, many generations deep, at `/recipes/<id>/family`. You only ever see recipes you may open, and a recipe you can't see leaves no gap or count behind. Large families are cut at 200 recipes with a note.
- Ratings on shared recipes: 1 to 5 stars with a few optional words, one per cook, never on your own recipe. The recipe shows the average and who rated it, kept apart from comments. You can change or take back your rating, and report someone else's; the admin can hide or remove reported ratings from the Moderation tab. Same rules as comments: needs the social switch, a recipe you can open, and no block with its owner.
- Comments and votes on shared recipes, on instances with **Let cooks follow each other** on. Anyone who can open a Public, Unlisted or Followers recipe can read its comments; signed-in cooks can comment, reply one level deep, and vote up or down on the recipe (not their own) and on comments (not their own). The author, the recipe's owner and the admin can delete a comment. Cooks can report a comment, and the admin sees reported comments in the Moderation tab, where **Hide** keeps a comment visible only to its author. A block ends a person's right to comment on the blocker's recipes and hides their comments from the blocker. Comments are limited to 10 a minute per cook. Backups carry comments, votes and comment reports.
- Follow cooks, and share a recipe with **Followers**: only its owner, the cooks who follow them and their households can open it. A cook's page lists their Followers recipes to their followers, and cooks can block each other. It is off until an admin turns on "Let cooks follow each other" (on for new community instances). See [following and Followers recipes](./self-hosting/creator-instances.md#following-and-followers-recipes).
- View counts for shared recipes, shown to their owner: one view per visitor per day, real readers only (not crawlers, previews, scripts or the owner), no cookies and no third-party analytics. `TANOOR_VIEW_COUNTS=false` turns it off. See [view counts](./self-hosting/email-and-accounts.md#view-counts).
- The Share panel on a recipe suggests a cover photo and a description before you make it public, and shows what readers will see as the credit. It only advises; nothing stops you sharing.
- Guide for operators of creator-heavy instances: [running an instance for creators](./self-hosting/creator-instances.md).
- Delete your own account under Settings → Profile (password required). Your data, shared items and photo files go; households you leave keep an owner. The admin account can't be deleted. See [email and accounts](./self-hosting/email-and-accounts.md#deleting-an-account).
- A public page for each cook, off until they turn it on under Settings → Profile: `/u/<address>` shows their name, photo, bio and Public recipes. See [public pages](./self-hosting/email-and-accounts.md#public-pages).
- Link previews: a shared recipe or a public cook page shows its title, description and photo when the link is pasted into a chat or social site. A recipe's author links to their public page when it is on.
- Optional Cloudflare Turnstile check on sign-up: set `TANOOR_TURNSTILE_SITE_KEY` and `TANOOR_TURNSTILE_SECRET_KEY`.

### Fixed

- Removing an account (by the admin) left its photo files on disk.

## [0.1.1] - 2026-12-14

### Fixed

- Behind two proxies (a Cloudflare Tunnel in front of a reverse proxy) every visitor shared one rate limit. Set `TANOOR_CLIENT_IP_HEADER` to the header the outer proxy sets.

## [0.1.0] - 2026-12-14

The first release.

### Added

- Accounts: first-run setup, sign-up, sign-in, email confirmation and password reset.
- Calendar apps: see and change your meal plan in any CalDAV app, with app passwords and an optional read-only link, under Preferences, Calendar.
- Meal planner: plan recipes or anything else onto breakfast, lunch, snack or dinner, by week or month, on your own plan or a household's (viewers only look). It is in the dock in place of the converter, which now sits with the planner under Tools in the account menu. The export includes your own planned meals.
- Shopping from the plan: make a shopping list from your planned meals, grouped by aisle, with what you already have left off.
- Search and filters: one row on Library and Explore, with searchable multi-selects for diet and free-from.
- Import: bring an export back into your account, recipes, lists, pantry and your own meal plan, on the same Tanoor or another, under Preferences, Your data. Importing the same file twice adds nothing twice.
- Pantry: keep the names of what you already have under Shopping, and your lists mark matching things **Already have**. Share it with a household like a list. Each item can have an amount, an expiry date, a place, notes and a photo; expired things are marked.
- Shopping lists: make lists, tick items off on a phone, and shop from one list together through a household (viewers only look).
- Households: start one, invite people with a code or an emailed link, give them roles, and share chosen recipes, collections and shopping lists with them. Nothing is shared by joining. A shared collection can be view only or let the household add recipes. Backups made before this version restore only into the version that made them, as with every database migration.
- Recipe photos: a cover, a photo per step and a gallery, cropped in the browser, stripped of location data and compressed on upload.
- Measurements: each cook chooses metric, US customary or amounts as written under Preferences; admins set the default for new accounts. Display only: recipes are never rewritten.
- Moderation: cooks can report another person's recipe when the Report button is on; the admin reviews reports under Moderation, and can hide, show again, dismiss or remove. A hidden recipe is visible to its owner only.
- Soft limits: the admin is warned as accounts (`TANOOR_SOFT_LIMIT_USERS`, default 100) and photo storage (`TANOOR_SOFT_LIMIT_STORAGE_GB`, default 10) near their limits, with a one-click Lock sign-ups. Nothing is blocked.
- Kitchen converter: weight, volume, liquid, temperature and length, from the navigation, a recipe or cooking mode; it works offline. Converting an ingredient between weight and volume is marked approximate.
- Setup: an optional last step with an invite link, a note when email is not configured and a pointer to backups; setup now ends on your Library.
- Docs: [From zero to your first recipe](self-hosting/thirty-minutes.md).

### Breaking

- Ingredient amounts now display in metric by default (US cups and ounces are converted, marked approximate). Nothing stored changes. To keep amounts as written, set Default measurements to "As the author wrote them" in Admin, General; each cook can also choose under Preferences, Food.
- Photos are stored in `TANOOR_MEDIA_DIR` (default `/data/media`). The bundled `compose.yaml` mounts a `media` volume there for the API and the worker; if you run Tanoor another way, mount one persistent volume at that path in both containers. Back it up together with Postgres.
- Set `BETTER_AUTH_SECRET` (`openssl rand -hex 32`) before upgrading. Tanoor will not start without it. Add it to `deploy/docker/.env` next to `POSTGRES_PASSWORD`.
