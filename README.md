# conversa-ui

Consola web del operador de Conversa. Next 16 (App Router) con CSS plano y
tokens de diseño en `app/globals.css`; el mockup visual de referencia está en
`docs/mockup-consola.html`.

## Levantar

1. La API de Conversa tiene que estar corriendo en `http://localhost:3100`.
2. `cp .env.example .env.local` (variables: `API_URL`, `SESION_COOKIE_NOMBRE`).
3. `pnpm install` y `pnpm dev` (la consola queda en `http://localhost:3000`).
4. Tests unitarios: `pnpm test` (vitest, sólo `lib/`).
5. Tests e2e: `pnpm exec playwright test`.

`e2e/sesion.spec.ts` entra de verdad contra la API, así que además necesita
`E2E_OPERADOR_EMAIL` y `E2E_OPERADOR_PASSWORD` en `.env.local` (las del operador
que sembró `pnpm seed` en el repo de la API). Sin ellas, el arnés de login
(`app/pruebas/sesion/route.ts`) responde 404 y el test falla diciéndolo. Ese test
es el único que prueba que el token no llega al navegador: no se saltea.

## La sesión

El token del operador vive en una cookie `httpOnly` y nunca llega al JavaScript
del navegador (decisión D-C). `lib/sesion.ts` la escribe y la lee; `lib/api.ts`
es el único lugar que la adjunta a un request. Un `Sesion` completo trae el JWT
en claro: **no** pasarlo como prop a un Client Component ni devolverlo desde una
Server Action, porque eso lo serializa y lo manda al navegador.

El navegador nunca habla con la API: sólo lo hace el servidor de Next. Usar pnpm,
con versiones exactas (sin `^` ni `~`).
