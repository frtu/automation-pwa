# syntax=docker/dockerfile:1
# Build context: the repository root. Two targets share one base:
#   engine   API, agent runtime and egress proxies (the command selects the process)
#   sandbox  the same code plus the command-line tools the agent works with

# node:24.24-bookworm-slim, a multi-architecture index (amd64, arm64; no 32-bit ARM)
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
ENV NODE_ENV=production PI_OFFLINE=1

FROM base AS build
WORKDIR /src
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY engine/package.json engine/
RUN pnpm install --frozen-lockfile --prod=false --filter @pa/engine --filter personal-assistant
COPY engine/tsconfig.json engine/tsconfig.build.json engine/
COPY engine/src engine/src
RUN pnpm --filter @pa/engine build \
 && pnpm --filter @pa/engine deploy --legacy --prod /out

FROM base AS engine
# npm and friends are not needed at run time.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /out/dist ./dist
# A new named volume inherits this mode, so any configured UID can use it.
RUN mkdir /policy && chmod 1777 /policy
USER 1000:1000
EXPOSE 8787
CMD ["node", "dist/index.js"]

FROM base AS sandbox
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bash ca-certificates curl git jq python3 python3-pip python3-venv ripgrep \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /out/dist ./dist
RUN mkdir -p /workspace /run/sandbox && chmod 1777 /workspace /run/sandbox
USER 1000:1000
CMD ["node", "dist/infrastructure/sandbox-worker.js"]
