# Imagen de producción de la consola (Next.js, output standalone).
#
# - `API_URL`, `CHATWOOT_ORIGEN` y `SESION_COOKIE_NOMBRE` se leen en RUNTIME (lib/api.ts, proxy.ts), no se
#   hornean en el build: la misma imagen sirve para cualquier despliegue. Se pasan como variables del contenedor.
# - Corre como `node` (sin privilegios), escucha en 0.0.0.0:3000.

# ── deps: instala dependencias con el lockfile ───────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.13.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ── build ────────────────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.13.0 --activate
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# ── runtime ──────────────────────────────────────────────────────────────────
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:3000/entrar" >/dev/null || exit 1
CMD ["node", "server.js"]
