ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS builder
WORKDIR /repo
RUN apk add --no-cache libc6-compat && corepack enable
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/seller/package.json ./apps/seller/package.json
COPY apps/storefront/package.json ./apps/storefront/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/api/package.json ./apps/api/package.json
RUN pnpm install --frozen-lockfile

# packages/* là shared source, cần giữ nguyên khi build.
COPY . .
ARG NEXT_PUBLIC_APP_URL=http://localhost:3001
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV BACKEND_URL=http://api:4000
RUN pnpm --filter seller build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /repo/apps/seller/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/seller/.next/static ./apps/seller/.next/static
COPY --from=builder --chown=node:node /repo/apps/seller/public ./apps/seller/public

USER node
EXPOSE 3000
CMD ["node", "apps/seller/server.js"]
