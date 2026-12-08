import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { limpiar, nuevaEmpresa, sembrarEmpresa } from "./semilla.ts";

/**
 * La pestaña «Bot» de la ficha de una empresa (`/empresas/[id]/bot`): el mismo formulario del panel, guardado por la API del operador.
 * Empresa de prueba sembrada por SQL (nunca una real); la limpieza está acotada a su id. SERIAL: el segundo test lee lo que guardó el primero.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const E = nuevaEmpresa(`E2E Bot ${SUFIJO}`, `e2e-bot-${SUFIJO}`);

test.describe.configure({ mode: "serial" });
test.beforeAll(() => sembrarEmpresa(creadas, E, 0, 0));
test.afterAll(() => limpiar(creadas));

test("la pestaña Bot está en la ficha y muestra el formulario con los valores por defecto", async ({ page }) => {
  await page.goto(`/empresas/${E.id}`);
  const pestanas = page.getByRole("navigation", { name: "Pestañas de la empresa" });
  await pestanas.getByRole("link", { name: "Bot" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${E.id}/bot$`));
  await expect(page.getByRole("heading", { name: "Bot", level: 1 })).toBeVisible();
  await expect(pestanas.getByRole("link", { name: "Bot" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" })).toHaveValue("3");
  // Sin tienda vinculada la sección de pago no rompe la pantalla.
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
});

test("editar el tope de pedidos, guardar, recargar: persiste", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/bot`);
  const tope = page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" });
  await tope.fill("9");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" })).toHaveValue("9");
});

test("un tope fuera de rango se rechaza sin guardar", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/bot`);
  await page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" }).fill("30");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("El tope de pedidos por cliente debe ser un número entero entre 1 y 20.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" })).toHaveValue("9");
});

test("una empresa que no existe da 404", async ({ page }) => {
  await page.goto(`/empresas/${randomUUID()}/bot`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
});

test("captura de la pestaña", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto(`/empresas/${E.id}/bot`);
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await page.screenshot({ path: "/tmp/claude-1000/s/423689824597/scratchpad/consola-bot.png", fullPage: true });
});
