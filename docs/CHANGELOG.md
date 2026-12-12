# Changelog

Changes go under `[Unreleased]`. Every release moves them into a new `## [x.y.z] - YYYY-MM-DD` section. Changes that need people running Tanoor to do something on upgrade go under `### Breaking`, with the steps to take.

## [Unreleased]

### Added

- Accounts: first-run setup, sign-up, sign-in, email confirmation and password reset.
- Recipe photos: a cover, a photo per step and a gallery, cropped in the browser, stripped of location data and compressed on upload.

### Breaking

- Photos are stored in `TANOOR_MEDIA_DIR` (default `/data/media`). The bundled `compose.yaml` mounts a `media` volume there for the API and the worker; if you run Tanoor another way, mount one persistent volume at that path in both containers. Back it up together with Postgres.
- Set `BETTER_AUTH_SECRET` (`openssl rand -hex 32`) before upgrading. Tanoor will not start without it. Add it to `deploy/docker/.env` next to `POSTGRES_PASSWORD`.
