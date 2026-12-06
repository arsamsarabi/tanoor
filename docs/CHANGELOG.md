# Changelog

Changes go under `[Unreleased]`. Every release moves them into a new `## [x.y.z] - YYYY-MM-DD` section. Changes that need people running Tanoor to do something on upgrade go under `### Breaking`, with the steps to take.

## [Unreleased]

### Added

- Accounts: first-run setup, sign-up, sign-in, email confirmation and password reset.

### Breaking

- Set `BETTER_AUTH_SECRET` (`openssl rand -hex 32`) before upgrading. Tanoor will not start without it. Add it to `deploy/docker/.env` next to `POSTGRES_PASSWORD`.
