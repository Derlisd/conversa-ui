# conversa-ui

Consola web del operador de Conversa. Next 16 (App Router) con CSS plano y
tokens de diseño en `app/globals.css`; el mockup visual de referencia está en
`docs/mockup-consola.html`.

## Levantar

1. La API de Conversa tiene que estar corriendo en `http://localhost:3100`.
2. `cp .env.example .env.local` (variables: `API_URL`, `SESION_COOKIE_NOMBRE`).
3. `pnpm install` y `pnpm dev` (la consola queda en `http://localhost:3000`).
4. Tests e2e: `pnpm exec playwright test`.

El navegador nunca habla con la API: sólo lo hace el servidor de Next. Usar pnpm,
con versiones exactas (sin `^` ni `~`).
