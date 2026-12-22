# Web dashboard (Next.js), built from the pnpm monorepo root. Production runs it on
# the VPS via infra/vps/deploy.sh (blue/green on ports 3000/3001 behind Caddy).
FROM node:22-alpine AS build

RUN corepack enable && corepack prepare pnpm@11.1.1 --activate

WORKDIR /app

# Install workspace dependencies (layer cache)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

RUN pnpm install --frozen-lockfile --filter web...

COPY apps/web apps/web
COPY packages/shared packages/shared

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_BASE_URL=https://neocharge.in

RUN pnpm --filter web build

FROM node:22-alpine

WORKDIR /app

COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public apps/web/public

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

USER node

EXPOSE 3000

CMD ["node", "apps/web/server.js"]
