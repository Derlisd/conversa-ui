import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarEmpresa, sembrarPersona } from "./semilla.ts";

/**
 * La sección "Bandeja" de una empresa, contra la API y la base de verdad (etapa 1c, Task 6).
 *
 * **Sólo corre con `E2E_CHATWOOT_STUB=1`** (si no, se salta entero): necesita una API con la integración con Chatwoot
 * ENCENDIDA cuyo `CHATWOOT_URL` apunte al Chatwoot de mentira que este mismo spec levanta en el puerto 3299 (usuario 1 ->
 * un enlace; cualquier otro -> 500). Contra la API viva con el Chatwoot real (o con la integración apagada) los tests de
 * esta pantalla no pueden pasar, por eso está fuera de la red normal. Con la integración apagada la pantalla dice
 * "La bandeja no está habilitada en este servidor." (lo cubre `page.test.tsx`).
 *
 * Cómo correrlo (0 logins gastados por el spec; el `globalSetup` gasta 2 contra la API que le toque):
 *   1. API desechable (en el repo de la API): compilar aparte, para no pisar `dist/`:
 *      `./node_modules/.bin/tsc -p tsconfig.build.json --outDir dist-tmp --tsBuildInfoFile dist-tmp/.tsbuildinfo`, y
 *      `CHATWOOT_URL=http://localhost:3299 CHATWOOT_PLATFORM_TOKEN=token-del-stub CHATWOOT_WEBHOOK_BASE_URL=http://localhost:3101 PORT=3101 node dist-tmp/main`
 *      (el stub lo levanta el spec, así que la API puede arrancar antes: sólo lo usa al pedir un enlace).
 *   2. Consola aparte (otro `distDir`, para no chocar con `pnpm dev`):
 *      `NEXT_DIST_DIR=.next-bandeja API_URL=http://localhost:3101/api/v1 pnpm exec next dev -p 3001`
 *   3. `E2E_CHATWOOT_STUB=1 CONSOLA_URL=http://localhost:3001 pnpm exec playwright test e2e/bandeja.spec.ts`
 *   4. Apagar todo, borrar `dist-tmp` y `.next-bandeja`, y revertir `tsconfig.json` (Next lo reescribe).
 * La API desechable comparte Redis y base con la viva: correrla poco tiempo.
 *
 * Los tests son SERIALES. El enlace del stub es un valor inventado (no un secreto real), pero se trata igual: un solo test
 * lo ve, y después se lo saca de la pantalla.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const emails: string[] = [];
const E = nuevaEmpresa(`E2E Bandeja ${SUFIJO}`, `e2e-bandeja-${SUFIJO}`);
const BUENO = `e2e-bandeja-bueno-${SUFIJO}@example.com`;
const CAIDO = `e2e-bandeja-caido-${SUFIJO}@example.com`;
const SIN_ACCESO = `e2e-bandeja-sin-${SUFIJO}@example.com`;
const AGENTE = `e2e-bandeja-agente-${SUFIJO}@example.com`;
const URL_PANTALLA = `/empresas/${E.id}/bandeja`;

test.describe.configure({ mode: "serial" });
test.skip(process.env.E2E_CHATWOOT_STUB !== "1", "Sólo con E2E_CHATWOOT_STUB=1 y una API apuntada al stub (ver el encabezado).");

/** El Chatwoot de mentira: `GET /platform/api/v1/users/1/login` da un enlace; cualquier otra cosa, 500. */
let stub: Server | undefined;
test.beforeAll(async () => {
  stub = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (/^\/platform\/api\/v1\/users\/1\/login$/.test(req.url ?? "")) return void res.end(JSON.stringify({ url: "https://bandeja.stub.example/login?sso=ENLACE-CENTINELA" }));
    res.statusCode = 500;
    res.end('{"error":"boom"}');
  });
  await new Promise<void>((ok) => stub!.listen(3299, ok));
});
test.afterAll(() => void stub?.close());

test.beforeAll(() => {
  sembrarEmpresa(creadas, E, 0, 0);
  psql(`UPDATE tenants SET chatwoot_cuenta_lista = true, chatwoot_account_id = 7 WHERE id = '${E.id}';`);
  sembrarPersona(emails, BUENO, E.id, "ADMIN");
  sembrarPersona(emails, CAIDO, E.id, "ADMIN");
  sembrarPersona(emails, SIN_ACCESO, E.id, "ADMIN");
  sembrarPersona(emails, AGENTE, E.id, "AGENTE");
  psql(`UPDATE usuarios SET chatwoot_user_id = 1 WHERE email = '${BUENO}';
        UPDATE usuarios SET chatwoot_user_id = 2 WHERE email = '${CAIDO}';
        UPDATE usuarios SET chatwoot_user_id = 3 WHERE email = '${AGENTE}';`);
});
test.afterAll(() => {
  limpiarPersonas(emails);
  limpiar(creadas);
});

const ficha = (page: Page, email: string) => page.locator("li[data-usuario]", { hasText: email });

async function abrir(page: Page) {
  await page.goto(URL_PANTALLA);
  await expect(page.getByRole("heading", { name: "Bandeja", level: 1 })).toBeVisible();
}

test("dice que la cuenta existe y lista sólo los ADMIN, con el botón sólo para los que ya están en la bandeja", async ({ page }) => {
  await abrir(page);
  await expect(page.getByText("La cuenta de la bandeja de esta empresa existe.")).toBeVisible();
  await expect(ficha(page, BUENO).getByRole("button", { name: /Generar enlace de ingreso/ })).toBeVisible();
  await expect(ficha(page, CAIDO).getByRole("button", { name: /Generar enlace de ingreso/ })).toBeVisible();
  await expect(ficha(page, SIN_ACCESO)).toContainText("Sin acceso todavía");
  await expect(ficha(page, SIN_ACCESO).getByRole("button")).toHaveCount(0);
  await expect(ficha(page, AGENTE)).toHaveCount(0);
});

test("el enlace se muestra UNA vez, con su aviso, y no vuelve al recargar", async ({ page }) => {
  await abrir(page);
  await ficha(page, BUENO).getByRole("button", { name: /Generar enlace de ingreso/ }).click();
  await expect(page.getByText("Es de un solo uso. Mandáselo por un canal privado.")).toBeVisible();
  await expect(page.getByLabel(`Enlace de ingreso de ${BUENO}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar" })).toBeVisible();
  expect(page.url()).not.toContain("sso");
  await page.getByRole("button", { name: "Ya lo mandé" }).click();
  await expect(page.getByLabel(`Enlace de ingreso de ${BUENO}`)).toHaveCount(0);
  await abrir(page);
  await expect(page.getByLabel(`Enlace de ingreso de ${BUENO}`)).toHaveCount(0);
  await expect(page.getByText("Es de un solo uso")).toHaveCount(0);
});

test("con Chatwoot caído sólo falla el enlace: mensaje legible, y el resto de la consola sigue", async ({ page }) => {
  await abrir(page);
  await ficha(page, CAIDO).getByRole("button", { name: /Generar enlace de ingreso/ }).click();
  const aviso = ficha(page, CAIDO).getByRole("alert");
  await expect(aviso).toContainText("No pudimos generar el enlace");
  await expect(aviso).not.toContainText("boom");
  await page.goto("/empresas");
  await expect(page.getByRole("heading", { name: "Empresas", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bandeja" }).first()).toBeVisible();
});

test("una empresa que no existe da 404", async ({ page }) => {
  // No se afirma el status HTTP: en desarrollo `notFound()` con el stream abierto responde 200 con la pantalla de 404.
  await page.goto(`/empresas/${randomUUID()}/bandeja`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bandeja", level: 1 })).toHaveCount(0);
});
