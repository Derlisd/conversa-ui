import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { limpiar, nuevaEmpresa, sembrarEmpresa } from "./semilla.ts";

/**
 * La pestaña «Integración CRM» de la ficha de una empresa (`/empresas/[id]/integracion-crm`): la misma configuración del panel, guardada por la
 * API del operador. Empresa de prueba sembrada por SQL (nunca una real); la limpieza está acotada a su id. SERIAL: cada test lee lo que guardó el anterior.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const E = nuevaEmpresa(`E2E CRM ${SUFIJO}`, `e2e-crm-${SUFIJO}`);
const CAPTURA = "/tmp/claude-1000/s/423689824597/scratchpad";

test.describe.configure({ mode: "serial" });
test.beforeAll(() => sembrarEmpresa(creadas, E, 0, 0));
test.afterAll(() => limpiar(creadas));

test("la pestaña está en la ficha y muestra los valores por defecto: todo apagado", async ({ page }) => {
  await page.goto(`/empresas/${E.id}`);
  const pestanas = page.getByRole("navigation", { name: "Pestañas de la empresa" });
  await pestanas.getByRole("link", { name: "Integración CRM" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${E.id}/integracion-crm$`));
  await expect(page.getByRole("heading", { name: "Integración CRM", level: 1 })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Transcripción de audios" })).not.toBeChecked();
  await expect(page.getByRole("spinbutton", { name: /Horas de inactividad/ })).toHaveValue("12");
  await expect(page.getByText(/IA del mes:/)).toBeVisible();
});

test("el operador prende la transcripción y queda guardado", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/integracion-crm`);
  const interruptor = page.getByRole("switch", { name: "Transcripción de audios" });
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await interruptor.click();
  await expect(interruptor).toBeChecked();
  await page.getByRole("spinbutton", { name: /Horas de inactividad/ }).fill("24");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("switch", { name: "Transcripción de audios" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Resúmenes" })).not.toBeChecked();
  await expect(page.getByRole("spinbutton", { name: /Horas de inactividad/ })).toHaveValue("24");
});

test("un rango fuera de límites se rechaza sin guardar", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/integracion-crm`);
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await page.getByRole("spinbutton", { name: /Horas de inactividad/ }).fill("100");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Las horas de inactividad deben ser un número entero entre 2 y 72.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: /Horas de inactividad/ })).toHaveValue("24");
});

test("suprimir pide confirmación con el texto exacto", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/integracion-crm`);
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Elegir" }).click();
  await page.getByRole("button", { name: /Suprimir datos/ }).click();
  await expect(page.getByText("Se borran los resúmenes y transcripciones de este contacto en Conecta y en Novasis. Si todavía es un lead (no cliente), también se anonimizan sus datos en Novasis; un cliente no se toca.")).toBeVisible();
});

test("una empresa que no existe da 404", async ({ page }) => {
  await page.goto(`/empresas/${randomUUID()}/integracion-crm`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
});

test("el panel de un administrador muestra la configuración", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ storageState: "e2e/.auth/admin.json" });
  try {
    const page = await contexto.newPage();
    await page.setViewportSize({ width: 1280, height: 1500 });
    await page.goto(`${baseURL}/integracion-crm`);
    await expect(page.getByRole("heading", { name: "Integración con el CRM", level: 1 })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Copiloto" })).toBeEnabled();
    await page.screenshot({ path: `${CAPTURA}/crm1-ui-panel.png`, fullPage: true });
  } finally {
    await contexto.close();
  }
});

test("captura de la pestaña", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1800 });
  await page.goto(`/empresas/${E.id}/integracion-crm`);
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await page.screenshot({ path: `${CAPTURA}/crm1-ui-consola.png`, fullPage: true });
});
