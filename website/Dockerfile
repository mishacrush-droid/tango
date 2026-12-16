# syntax=docker/dockerfile:1
# Multi-stage EU Container Build for Tango Web & Fenced Worker
# Compatible with Scaleway Serverless Containers, Clever Cloud, Railway, and Fly.io (eu-west-3 Paris).

FROM node:22-alpine AS base
WORKDIR /app/website
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json pnpm-workspace.yaml* package-lock.json* ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/ai/package.json ./packages/ai/package.json
COPY packages/config/package.json ./packages/config/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/domain/package.json ./packages/domain/package.json
COPY packages/ledger/package.json ./packages/ledger/package.json
COPY packages/notifications/package.json ./packages/notifications/package.json
COPY packages/payments/package.json ./packages/payments/package.json
COPY packages/storage/package.json ./packages/storage/package.json
COPY packages/testing/package.json ./packages/testing/package.json
COPY packages/ui/package.json ./packages/ui/package.json
RUN npm install --no-audit --no-fund

FROM deps AS builder
COPY . .
ENV NODE_ENV=production
ENV NEXT_STANDALONE=1
RUN node scripts/build-worker.mjs && npm run build

FROM node:22-alpine AS runner
WORKDIR /app/website
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/website/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/website/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/website/apps/web/public ./apps/web/public
COPY --from=builder --chown=node:node /app/website/apps/worker/dist ./apps/worker/dist
COPY --from=builder --chown=node:node /app/website/packages/db/src/migrations ./packages/db/src/migrations

USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
