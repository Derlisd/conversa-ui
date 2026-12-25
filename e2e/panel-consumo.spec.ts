import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { psql } from "./semilla.ts";

/**
 * TODO lo que lee o cambia el techo y el consumo de la empresa del ADMIN (la de `admin.json`: techo 100, 86 mensajes este mes) vive
 * en ESTE archivo, y es serial. Sesión del ADMIN del global-setup: **0 logins**.
 *
 * **Por qué están juntos (la carrera que esto evita).** Antes, dos tests de `panel.spec.ts` ponían el techo de esta misma empresa
 * en 0 y en NULL mientras `panel-consumo.spec.ts` afirmaba que era 100 con 86 mensajes (barra al 86 %). Se creía seguro porque
 * `panel.spec.ts` era serial (ruling P4-I), y estaba MAL: `test.describe.configure({ mode: "serial" })` ordena los tests de UN
 * archivo, no los archivos entre sí, y `playwright.config.ts` no fija `workers`, o sea que dos archivos corren en dos workers a
 * la vez. Si el UPDATE de uno caía entre el `goto` y la aserción del otro, éste leía "Sin techo" donde esperaba "86%": un rojo
 * intermitente que no dice nada del código. Un archivo serial no tiene esa carrera: un test a la vez, y el `afterAll` deja el techo en 100.
 *
 * Regla para los specs futuros: si tocás (o leés para afirmar) el techo o el consumo de la empresa del ADMIN, va acá. **No se
 * "arregla" tocando `workers` ni agregando `maxWorkers`.** (Los specs del operador que leen el tablero agregado, `hoy` y
 * `consumo`, ven esta empresa entre todas: una pantalla global no se puede aislar así.)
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
  // Dentro de la sección: mientras llega la página, Next tiene además una copia oculta del contenido y `getByText` la cuenta.
  const consumo = page.getByRole("region", { name: "Consumo del mes" });
  await expect(consumo.getByText("86", { exact: true })).toBeVisible();
  await expect(consumo.getByText(/de 100 mensajes/)).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuetext", "86%");
});

test("al 86 % la cifra y el dibujo coinciden, y la barra no se sale de su caja", async ({ page }) => {
  await page.goto("/mi-empresa");
  await expect(page.getByRole("heading", { name: nombre, level: 1 })).toBeVisible();
  const meter = page.getByRole("meter");
  await expect(meter).toHaveAttribute("aria-valuetext", "86%");
  await expect(page.getByRole("region", { name: "Consumo del mes" }).getByText("86%", { exact: true })).toBeVisible();
  const caja = await meter.boundingBox();
  const relleno = await meter.locator("span").boundingBox();
  expect(caja && relleno).toBeTruthy();
  expect(relleno!.width).toBeLessThanOrEqual(caja!.width);
  expect(Math.round((relleno!.width / caja!.width) * 100)).toBe(86);
});

test("dentro del techo no hay aviso de exceso", async ({ page }) => {
  await page.goto("/mi-empresa");
  await expect(page.getByRole("meter")).toBeVisible();
  await expect(page.getByText(/te pasaste del techo/i)).toHaveCount(0);
});

// Al final, a propósito: estos dos cambian el techo (el `afterAll` lo restaura) y los de arriba afirman techo 100 con 86 mensajes. El orden
// de un archivo serial es el de aquí, así que ninguno ve el techo cambiado.
test("un techo 0 se muestra como ilimitado, no como '0 permitidos'", async ({ page }) => {
  psql(`UPDATE tenants SET techo_mensual = 0 WHERE id = '${tenantId}';`);
  await page.goto("/mi-empresa");
  await expect(page.getByText("Sin techo").first()).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
  await expect(page.getByText(/de 0 mensajes/)).toHaveCount(0);
});

test("un techo null también es ilimitado", async ({ page }) => {
  psql(`UPDATE tenants SET techo_mensual = NULL WHERE id = '${tenantId}';`);
  await page.goto("/mi-empresa");
  await expect(page.getByText("Sin techo").first()).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
});
