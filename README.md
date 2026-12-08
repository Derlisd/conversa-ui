# conversa-ui

Consola web del operador de Novasis Conecta y panel de la empresa. Next 16 (App Router) con el kit de UI del ERP
(Tailwind v4 + radix-ui, en `components/ui/`; guía en `docs/ui.md`) y los tokens de tema en `app/globals.css`.
Las pantallas que todavía no pasaron al kit conservan sus CSS modules.

## Levantar

1. La API de Novasis Conecta tiene que estar corriendo en `http://localhost:3100`.
2. `cp .env.example .env.local` (variables: `API_URL`, `SESION_COOKIE_NOMBRE`).
3. `pnpm install` y `pnpm dev` (la consola queda en `http://localhost:3000`).
4. Tests unitarios: `pnpm test` (vitest, sólo `lib/`).
5. Tests e2e: `pnpm exec playwright test`.

Los e2e entran de verdad contra la API, así que además necesitan
`E2E_OPERADOR_EMAIL` y `E2E_OPERADOR_PASSWORD` en `.env.local` (las del operador
que sembró `pnpm seed` en el repo de la API; `playwright.config.ts` las carga).

- `e2e/global-setup.ts` entra **una vez** por la pantalla `/entrar` y guarda la
  sesión en `e2e/.auth/operador.json` (ignorado por git: tiene una cookie viva);
  el resto de los specs arrancan ya dentro. **No se cachea entre corridas**: la
  aserción de que el token no llega al navegador (`e2e/sesion.spec.ts`, la única
  que prueba D-C) dejaría de morder.
- `e2e/entrar.spec.ts` es el único spec que entra por la pantalla; crea sus
  propias empresas y personas y borra sólo lo suyo.
- **Presupuesto de throttle:** `POST /auth/login` admite 10 por minuto por IP y
  una corrida completa gasta 6. Dos corridas seguidas en menos de un minuto dan
  429; el error lo dice. Esperá un minuto.

- `e2e/bandeja.spec.ts` (sección Bandeja) está **fuera de la red normal**: sólo corre con `E2E_CHATWOOT_STUB=1` y una API desechable apuntada al Chatwoot de mentira que levanta el propio spec (puerto 3299). Los pasos exactos están en el encabezado del spec. Sin la variable se salta.

- **`pnpm captura`** rehace `docs/capturas/hoy.png`, `empresas.png`, `empresas-persona.png`, `canales.png`, `entregas.png` y `consumo.png` (siembra demo y una persona ya existente, así ninguna captura puede mostrar una contraseña generada; build de producción, tema oscuro, limpia y verifica que la base quedó igual; gasta 1 login y usa el puerto 3010; compila en `.next-captura`, así que NO hace falta parar `pnpm dev`; no correrlo pegado a Playwright). Es también lo único que atrapa que el riel necesite `Suspense` en rutas dinámicas: `next dev` no lo avisa, `pnpm build` sí. Rehacerla cuando cambie la pantalla.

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
