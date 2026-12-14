# Operations

## Upgrades

Migrations apply when `api` starts, so there is no separate migration step. There is no downgrade: to go back, restore the backup you took before upgrading. Before you upgrade:

1. Read the `### Breaking` entries in the [changelog](../CHANGELOG.md) (or the [release notes](https://github.com/arsamsarabi/tanoor/releases)) for every version since yours.
2. Take a backup ([From zero to your first recipe](./thirty-minutes.md) shows how). A backup restores only into the version that made it.

Then set `TANOOR_VERSION` in `deploy/docker/.env` to the new version and run:

```sh
git pull
docker compose -f deploy/docker/compose.yaml pull
docker compose -f deploy/docker/compose.yaml up -d --wait
```

`git pull` brings the Compose file up to date with the release. Pinning a version is better than following `latest`: an upgrade happens only when you choose it. If you built the image yourself with `--build`, run `pull` before `up`, or Compose keeps using the local build.

To check that it worked, open `/api/health`: it reports the version.

## Verify the image

Each release image is signed with [cosign](https://docs.sigstore.dev/cosign/) by the release workflow, without a long-lived key, and carries an SBOM and a provenance attestation.

```sh
cosign verify ghcr.io/arsamsarabi/tanoor:0.1.0 \
  --certificate-identity-regexp '^https://github\.com/arsamsarabi/tanoor/\.github/workflows/release\.yml@refs/tags/v' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

It succeeds only for an image signed by `release.yml` in this repository, on a version tag. To see the SBOM: `docker buildx imagetools inspect ghcr.io/arsamsarabi/tanoor:0.1.0 --format '{{json .SBOM}}'`.
