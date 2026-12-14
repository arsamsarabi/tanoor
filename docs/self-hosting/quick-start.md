# Quick start

New to Tanoor? Follow [From zero to your first recipe](./thirty-minutes.md) instead: it covers setup, a reverse proxy, email, moderation and backups too.

Run Tanoor with Docker Compose. It starts Postgres, the API (which also serves the web app) and the background worker.

You need [Docker](https://docs.docker.com/get-docker/) with the Compose plugin. Compose pulls the published image, `ghcr.io/arsamsarabi/tanoor`, for amd64 and arm64.

## 1. Get the code

```sh
git clone https://github.com/arsamsarabi/tanoor.git
cd tanoor
```

## 2. Set the database password and the auth secret

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > deploy/docker/.env
echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" >> deploy/docker/.env
echo "TANOOR_VERSION=0.1.1" >> deploy/docker/.env
```

The password must be URL-safe because it goes into `DATABASE_URL`, hence the hex value. Compose refuses to start without either value. `BETTER_AUTH_SECRET` signs sessions, so keep it.

`TANOOR_VERSION` pins the release you run; pick the newest from [Releases](https://github.com/arsamsarabi/tanoor/releases). Without it Compose runs `latest`. To check that the image came from this repository's release workflow, see [Verify the image](./operations.md#verify-the-image). To build the image from your checkout instead, add `--build` to `docker compose up`.

## 3. Start

```sh
docker compose -f deploy/docker/compose.yaml up -d
```

The `api` service is healthy once `/api/ready` reports that the database answers. Open <http://localhost:3000>; the first visit asks for a setup code from the log (see [email and accounts](./email-and-accounts.md)). To use another port, set `TANOOR_PORT` in `deploy/docker/.env`.

## Check it works

- `http://localhost:3000/api/health` reports the server and its version.
- `http://localhost:3000/api/ready` succeeds once Postgres answers.

## Stop

```sh
docker compose -f deploy/docker/compose.yaml down        # keeps the data
docker compose -f deploy/docker/compose.yaml down -v     # deletes the database volume
```

See [Environment variables](./environment.md) for every setting.
