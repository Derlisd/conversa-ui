import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { psql } from "./semilla.ts";

/**
 * El panel del tenant contra la API y la base de verdad (Task 7).
 *
 * El ruteo (ADMIN -> panel, AGENTE -> /sin-acceso, el selector sin las empresas de AGENTE) se afirma donde se
 * entra por la pantalla: `e2e/global-setup.ts` (el ADMIN cae en el panel) y `e2e/entrar.spec.ts`. Acá: el
 * contenido del panel, con la sesión del ADMIN que produce el global-setup. **0 logins.**
 *
 * La empresa del ADMIN (techo 100, 86 mensajes este mes) la crea y la borra el global-setup. Los tests son SERIALES:
 * el segundo y el tercero cambian su techo por SQL y el `afterAll` lo deja en 100.
 */
test.use({ storageState: "e2e/.auth/admin.json" });
test.describe.configure({ mode: "serial" });

const { tenantId, nombre } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { tenantId: string; nombre: string };
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tenantId)) throw new Error("admin-datos.json: tenantId que no es un UUID");

test.afterAll(() => {
  psql(`UPDATE tenants SET techo_mensual = 100 WHERE id = '${tenantId}';`);
});

test("el panel muestra el nombre de la empresa y su consumo contra el techo", async ({ page }) => {
  await page.goto("/mi-empresa");
  await expect(page.getByRole("heading", { name: nombre, level: 1 })).toBeVisible();
  await expect(page.getByText("86", { exact: true })).toBeVisible();
  await expect(page.getByText(/de 100 mensajes/)).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuetext", "86%");
});

test("un techo 0 se muestra como ilimitado, no como '0 permitidos'", async ({ page }) => {
  psql(`UPDATE tenants SET techo_mensual = 0 WHERE id = '${tenantId}';`);
  await page.goto("/mi-empresa");
  await expect(page.getByText("Sin techo")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
  await expect(page.getByText(/de 0 mensajes/)).toHaveCount(0);
});

test("un techo null también es ilimitado", async ({ page }) => {
  psql(`UPDATE tenants SET techo_mensual = NULL WHERE id = '${tenantId}';`);
  await page.goto("/mi-empresa");
  await expect(page.getByText("Sin techo")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
});

test.describe("un operador", () => {
  test.use({ storageState: "e2e/.auth/operador.json" });

  test("sigue cayendo en /hoy", async ({ page }) => {
    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/hoy$/);
    await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
  });
});

test("sin JavaScript el panel no queda en un 'Cargando…' eterno: dice por qué (Ruling P2-H, el mismo mecanismo que la consola)", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false, storageState: "e2e/.auth/admin.json" });
  try {
    const pagina = await contexto.newPage();
    await pagina.goto(`${baseURL}/mi-empresa`);
    const lienzo = pagina.getByRole("main");
    // `locator`, no `getByText`: el <noscript> se renderiza y se ve, pero getByText no lo encuentra.
    await expect(lienzo.locator("noscript p")).toBeVisible();
    await expect(lienzo.locator("noscript p")).toContainText("necesita JavaScript");
    await expect(lienzo.locator("p", { hasText: "Cargando…" })).toBeHidden();
  } finally {
    await contexto.close();
  }
});

test("desde una pantalla hija se llega a otra sin cerrar la sesión, y la actual está marcada (el panel no es un viaje de ida)", async ({ page }) => {
  await page.goto("/llaves");
  const riel = page.getByRole("navigation", { name: "Secciones" });
  await expect(riel.getByRole("link")).toHaveText(["Mi empresa", "Canales", "Llaves de API", "Hosts permitidos", "Webhooks"]);
  await expect(riel.locator('[aria-current="page"]')).toHaveText("Llaves de API");
  await riel.getByRole("link", { name: "Hosts permitidos" }).click();
  await expect(page).toHaveURL(/\/hosts$/);
  await expect(page.getByRole("heading", { name: "Hosts permitidos", level: 1 })).toBeVisible();
  await expect(riel.locator('[aria-current="page"]')).toHaveText("Hosts permitidos");
  await riel.getByRole("link", { name: "Mi empresa" }).click();
  await expect(page).toHaveURL(/\/mi-empresa$/);
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible(); // seguimos con la sesión
});
