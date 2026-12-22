# Production image for Google Cloud Run (northamerica-northeast2).
# Build:  gcloud builds submit --config cloudbuild.yaml
# NEXT_PUBLIC_* values are baked into the browser bundle at build time,
# so they are build args here, not Cloud Run runtime variables.

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM node:22-slim AS builder
WORKDIR /app
ARG API_BASE_URL=https://api.estate-4u.com
ARG NEXT_PUBLIC_API_BASE_URL=https://api.estate-4u.com
ARG NEXT_PUBLIC_SITE_URL=https://homeatlas.ca
ENV API_BASE_URL=$API_BASE_URL \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 8080
CMD ["node", "server.js"]
