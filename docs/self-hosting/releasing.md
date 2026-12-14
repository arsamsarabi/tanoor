# Releasing

Maintainer steps to cut a release. Pushing a `vX.Y.Z` tag runs [`release.yml`](../../.github/workflows/release.yml): it runs CI, builds and pushes the image for amd64 and arm64 to `ghcr.io/arsamsarabi/tanoor` (tagged `X.Y.Z`, `X.Y` and `latest`), signs it with cosign, and creates the GitHub Release with the version's changelog section as its notes. A tag with a pre-release suffix, such as `v1.0.0-rc.1`, becomes a GitHub pre-release and gets only its `X.Y.Z` image tag.

1. In a pull request, prepare [`docs/CHANGELOG.md`](../CHANGELOG.md): move everything under `[Unreleased]` into a new `## [X.Y.Z] - YYYY-MM-DD` section with today's date, and leave `[Unreleased]` empty above it. The workflow refuses a tag whose section is missing, undated or empty. Check it with `.github/scripts/release-notes.sh X.Y.Z`. Update the pinned `TANOOR_VERSION=` in the [quick start](./quick-start.md) and the README.
2. Merge the pull request into `main`.
3. Tag the merge commit and push the tag. A signed tag (`git tag -s`) is preferred; a lightweight tag (`git tag vX.Y.Z`) also works.

   ```sh
   git switch main && git pull
   git tag -s vX.Y.Z -m "vX.Y.Z"
   git push origin vX.Y.Z
   ```

4. Watch the run: `gh run watch $(gh run list --workflow release.yml --limit 1 --json databaseId --jq '.[0].databaseId')`, or Actions → Release.
5. Check the result:

   ```sh
   cosign verify ghcr.io/arsamsarabi/tanoor:X.Y.Z \
     --certificate-identity-regexp '^https://github\.com/arsamsarabi/tanoor/\.github/workflows/release\.yml@refs/tags/v' \
     --certificate-oidc-issuer https://token.actions.githubusercontent.com
   ```

   Then run the image and check that `/api/health` reports version `X.Y.Z`.

   The first release creates the GHCR package as private. Make it public once, under the package's settings on GitHub, so people can pull it without signing in.

If the run fails before the image is pushed, fix the cause on `main`, then move the tag: `git push origin :refs/tags/vX.Y.Z`, tag again, and push it again.
