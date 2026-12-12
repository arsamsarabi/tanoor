# One image for the API (which serves the built web app) and the worker (compose overrides the command).
# Build from the repo root: docker build -f deploy/docker/Dockerfile -t tanoor .
ARG BUN_VERSION=1.4.3

FROM oven/bun:${BUN_VERSION}-alpine AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/server/package.json apps/server/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/api-client/package.json packages/api-client/
COPY packages/media/package.json packages/media/
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Only the server's and worker's production dependencies, with the workspace layout they need.
FROM oven/bun:${BUN_VERSION}-alpine AS prod-deps
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/server/package.json apps/server/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/api-client/package.json packages/api-client/
COPY packages/media/package.json packages/media/
RUN bun install --frozen-lockfile --production --filter @tanoor/server --filter @tanoor/worker

FROM oven/bun:${BUN_VERSION}-alpine
WORKDIR /app
ENV NODE_ENV=production \
    TZ=UTC \
    TANOOR_WEB_DIR=apps/web/dist \
    PORT=3000
# Package manifests and node_modules (root and per-package), then the sources on top.
COPY --from=prod-deps /app ./
COPY tsconfig.base.json ./
COPY apps/server apps/server
COPY apps/worker apps/worker
COPY packages/core packages/core
COPY packages/db packages/db
COPY packages/media packages/media
COPY --from=build /app/apps/web/dist apps/web/dist
ARG TANOOR_VERSION=0.0.0
ENV TANOOR_VERSION=${TANOOR_VERSION}
# Photos (TANOOR_MEDIA_DIR); a named volume mounted here starts with this owner.
RUN mkdir -p /data/media && chown bun:bun /data/media
USER bun
EXPOSE 3000
CMD ["bun", "apps/server/src/index.ts"]
