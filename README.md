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
del navegador (decisión D-C). `lib/sesion.ts` es el único módulo que lo toca, y
no exporta el valor: exporta el acto de adjuntarlo
(`adjuntarCredencial(cabeceras)`), cuyo único llamador es `apiFetch`
(`lib/api.ts`). `leerSesion()` devuelve quién está mirando —`usuarioId`,
`email`, `tenantId`, `expiraEn`— y **no** el token, así que es seguro pasarla
para abajo: no existe ninguna expresión cuyo valor sea el JWT y que alguien
pueda serializar en un payload RSC por descuido. Los dos módulos importan
`server-only`: si entran en el grafo de un Client Component, el build falla.

El navegador nunca habla con la API: sólo lo hace el servidor de Next. Usar pnpm,
con versiones exactas (sin `^` ni `~`).
