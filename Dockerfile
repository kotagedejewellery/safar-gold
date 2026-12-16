FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=build-only-not-a-runtime-secret-4ad1f2c3 npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
RUN mkdir -p /app/video-data && chown node:node /app/video-data
COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/scripts/migrate-production.mjs ./scripts/migrate-production.mjs
COPY --from=build --chown=node:node /app/scripts/create-first-admin.mjs ./scripts/create-first-admin.mjs
COPY --from=build --chown=node:node /app/scripts/seed-production-master.mjs ./scripts/seed-production-master.mjs
COPY --from=build --chown=node:node /app/scripts/seed-data ./scripts/seed-data
COPY --from=build --chown=node:node /app/migrations ./migrations
USER node
EXPOSE 3000
CMD ["node", "build"]
