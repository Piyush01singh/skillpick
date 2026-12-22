# Builds the MCP server from this source tree. It never installs a published
# Skillpick package, so it can be tested before a release exists. Build from a
# checkout of the release tag (or pass SKILLPICK_REVISION) so the container can
# download that release's signed catalog. No catalog, models or secrets are
# part of the image.
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

FROM ${NODE_IMAGE} AS build
ARG SKILLPICK_REVISION
ENV CI=true
WORKDIR /src
RUN npm install --global --no-audit --no-fund pnpm@10.28.0
COPY . .
# Pack exactly what npm would publish, then add the locked runtime dependencies.
RUN pnpm install --frozen-lockfile \
    && pnpm build \
    && node scripts/image-revision.mjs \
    && mkdir -p /out /app \
    && npm pack --pack-destination /out \
    && tar -xzf /out/*.tgz -C /app --strip-components=1 \
    && cp -R "dist/ort/linux-$(node -p process.arch)" /app/dist/ort/ \
    && cp scripts/docker-entrypoint.mjs /app/entrypoint.mjs \
    && rm -rf node_modules \
    && pnpm install --frozen-lockfile --prod --config.node-linker=hoisted \
    && cp -R node_modules /app/node_modules

FROM ${NODE_IMAGE}
ENV NODE_ENV=production HOME=/home/node
COPY --from=build /app /app
RUN mkdir -p /home/node/.skillpick && chown node:node /home/node/.skillpick
USER node
WORKDIR /home/node
CMD ["node", "/app/entrypoint.mjs"]
