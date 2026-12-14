# From zero to your first recipe in 30 minutes

This is the supported install path: Docker Compose on one machine. Follow it top to bottom. The timings come from a dry run on a fresh Compose project (an Apple-silicon laptop). That run built the image from source; pulling the published image is usually quicker (not measured).

You need:

- [Docker](https://docs.docker.com/get-docker/) with the Compose plugin
- `git` and `openssl`
- a terminal and a browser

| Step | What | Takes |
| --- | --- | --- |
| 1 | Get the code | 1 min |
| 2 | Set the two secrets | 1 min |
| 3 | Start | a few minutes the first time, while the image downloads (estimate) |
| 4 | Create the admin account | 2 min |
| 5 | Choose what the instance is for | 1 min |
| 6 | Get your Tanoor ready (optional) | 1 min |
| 7 | Add your first recipe | 5 min |
| 8 | Before you invite anyone | 10 min |

Steps 1 to 3 were timed on the run; the browser steps are estimates from the first-run end-to-end test.

## 1. Get the code

```sh
git clone https://github.com/arsamsarabi/tanoor.git
cd tanoor
```

Compose pulls the published image, `ghcr.io/arsamsarabi/tanoor`; set `TANOOR_VERSION` in `deploy/docker/.env` to pin a [release](https://github.com/arsamsarabi/tanoor/releases).

## 2. Set the two secrets

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/docker/.env
echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" >> deploy/docker/.env
```

`BETTER_AUTH_SECRET` signs sessions: keep this file, and do not change the secret later (everyone would be signed out).

## 3. Start

```sh
docker compose -f deploy/docker/compose.yaml up -d --wait
```

`--wait` returns when the API reports healthy. Check it:

```sh
curl http://localhost:3000/api/ready
```

Open <http://localhost:3000>. If the port is taken, add `TANOOR_PORT=3010` to `deploy/docker/.env` and run the command again.

## 4. Create the admin account

The first visit asks for a **setup code**. It proves you run the server. Read it from the log:

```sh
docker compose -f deploy/docker/compose.yaml logs api | grep "setup code"
```

Enter your name, email, a password of at least 10 characters and the code. Five wrong codes replace the code with a new one, and 25 lock setup until you restart (`docker compose -f deploy/docker/compose.yaml restart api`).

## 5. Choose what the instance is for

| Choice | Who can sign up | Report button |
| --- | --- | --- |
| Just me | Nobody else | Off |
| Family and friends | People you invite | On |
| Public community | Anyone | On |

Every value can be changed later under your avatar, Admin. **Do not pick Public community unless you will moderate**: open sign-ups invite spam. Choose Family and friends, or lock sign-ups, until you are ready (step 8).

## 6. Get your Tanoor ready (optional)

Setup ends with a last step you can skip with **Go to your library**. It shows only what applies to your instance:

- an invite link to send to someone, unless you chose Just me
- a note if email is not set up (step 8)
- a link to **Backup and restore**

## 7. Add your first recipe

1. Choose **New** in the bottom bar.
2. Give it a name, paste or type the ingredients and the method, and add a cover photo.
3. **Save recipe.** It opens the recipe page. Choose **Cook** to try cooking mode.

Your recipes are Private until you share them from the recipe page.

## 8. Before you invite anyone

### Behind a reverse proxy (HTTPS)

Put Tanoor behind a proxy that terminates HTTPS (Caddy, nginx, Traefik) and set, in `deploy/docker/.env`:

```sh
TANOOR_URL=https://recipes.example.com
TANOOR_TRUSTED_PROXY=true
```

`TANOOR_TRUSTED_PROXY=true` makes Tanoor take the client address from the last `X-Forwarded-For` entry. Turn it on **only** when your own proxy sets that header and nothing else can reach Tanoor directly, otherwise anyone can fake an address and dodge the rate limits. With Caddy the proxy is one line: `recipes.example.com { reverse_proxy localhost:3000 }`. Then `docker compose -f deploy/docker/compose.yaml up -d` to apply.

### Email (optional)

Without an SMTP server there is no password reset and no email confirmation. To turn it on, set both:

```sh
TANOOR_SMTP_URL=smtp://user:pass@mail.example.com:587?requireTLS=true
TANOOR_MAIL_FROM="Tanoor <tanoor@example.com>"
```

With email on, new accounts must confirm their address before signing in. Details: [Email and accounts](./email-and-accounts.md).

### Who can sign up, and keeping it clean

- **Invite only** is the recommended setting for anything reachable from the internet. Admin, People, People I invite, then Create invite link: each link works once and lasts 7 days.
- **Lock sign-ups** (Admin, Instance, Usage) switches registration to Only me in one click. You can still make accounts yourself.
- With the Report button on, signed-in cooks can report another person's recipe. Admin, **Moderation** tab (under your avatar) lists reported and hidden recipes: **Hide** removes a recipe from everyone but its owner, **Dismiss reports** keeps it, **Remove** deletes it for good.
- **Soft limits** warn you before the box fills up. The Usage card under Admin, Instance, and a notice on your Library page, show accounts and photo storage against `TANOOR_SOFT_LIMIT_USERS` (default 100) and `TANOOR_SOFT_LIMIT_STORAGE_GB` (default 10). `0` turns a meter off. Nothing stops working at a limit.

### Measurements

New accounts see amounts in metric. Change that default under Admin, Instance. Each cook can choose metric, US customary or as written under Preferences. It only changes how amounts look; recipes are never rewritten. Converted amounts are approximate, and cups are never turned into grams.

### Backups

Tanoor keeps data in two Docker volumes: `postgres` and `media` (photos). Back up both, together. Admins can download one file with everything from **Admin, Instance, Backup and restore**, and restore it there. The file includes password hashes and private recipes and is not encrypted: store it like a password file. A backup restores only into the same Tanoor version. See [Backup and restore in the README](../../README.md#backup-and-restore). Each cook can export their own recipes from Preferences ([export format](../product/export-format.md)).

### Upgrading

1. Download a backup first (above).
2. `git pull`, and set the new `TANOOR_VERSION` if you pin one
3. `docker compose -f deploy/docker/compose.yaml pull`
4. `docker compose -f deploy/docker/compose.yaml up -d --wait`

Database migrations run when the API starts. Read the [changelog](../CHANGELOG.md): anything under **Breaking** needs a step from you before you upgrade.

## If something goes wrong

- `docker compose -f deploy/docker/compose.yaml logs api` shows why the API did not start. A missing `POSTGRES_PASSWORD` or `BETTER_AUTH_SECRET` is named in the message.
- The setup code is gone from the log: restart the API, which prints a fresh one while no account exists.
- Start again from scratch: `docker compose -f deploy/docker/compose.yaml down -v` deletes the database and photos.

Every setting is in [Environment variables](./environment.md).
