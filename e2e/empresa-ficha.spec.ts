import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { elegir } from "./elegir.ts";
import { limpiar, limpiarPersonas, nuevaEmpresa, sembrarEmpresa, sembrarPersona } from "./semilla.ts";

/**
 * La ficha de una empresa (`/empresas/[id]`): cabecera, pestañas, tabla de personas con búsqueda y filtros en la URL, y las
 * acciones por fila y de la cabecera. Las personas y la empresa se siembran por SQL (sin contraseñas reales en juego);
 * lo que se prueba es lo que hace la PANTALLA con la API.
 *
 * SERIAL e interdependiente (los cambios de rol se encadenan): se corre el archivo entero. Hace 0 logins.
 * Limpieza acotada a la empresa y a los dos emails de este spec.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const emails: string[] = [];
const E = nuevaEmpresa(`E2E Ficha ${SUFIJO}`, `e2e-ficha-${SUFIJO}`);
const ADMIN = `e2e-ficha-admin-${SUFIJO}@example.com`;
const AGENTE = `e2e-ficha-agente-${SUFIJO}@example.com`;

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  sembrarEmpresa(creadas, E, 0, 0);
  sembrarPersona(emails, ADMIN, E.id, "ADMIN");
  sembrarPersona(emails, AGENTE, E.id, "AGENTE");
});
test.afterAll(() => {
  limpiarPersonas(emails);
  limpiar(creadas);
});

const fila = (page: Page, email: string) => page.getByRole("row").filter({ hasText: email });
const ficha = (page: Page) => page.goto(`/empresas/${E.id}`);

test("la ficha muestra la cabecera, las pestañas y las personas", async ({ page }) => {
  await ficha(page);
  await expect(page.getByRole("heading", { name: E.nombre, level: 1 })).toBeVisible();
  await expect(page.getByText("Activa", { exact: true })).toBeVisible();
  const pestanas = page.getByRole("navigation", { name: "Pestañas de la empresa" });
  for (const nombre of ["Personas", "Canales", "Consumo", "Bot", "Webhooks", "Entregas", "Bandeja"]) await expect(pestanas.getByRole("link", { name: nombre })).toBeVisible();
  await expect(pestanas.getByRole("link", { name: "Personas" })).toHaveAttribute("aria-current", "page");
  await expect(fila(page, ADMIN)).toHaveCount(1);
  await expect(fila(page, AGENTE)).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Dar de alta una persona" })).toHaveAttribute("href", `/empresas/${E.id}/personas`);
});

test("la búsqueda y el filtro de rol viajan en la URL y los resuelve el servidor", async ({ page }) => {
  await ficha(page);
  await page.getByRole("textbox", { name: "Buscar personas" }).fill(AGENTE);
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(AGENTE).replace(/\./g, "\\.")}`));
  await expect(fila(page, AGENTE)).toHaveCount(1);
  await expect(fila(page, ADMIN)).toHaveCount(0);

  await page.goto(`/empresas/${E.id}?rol=ADMIN`);
  await expect(fila(page, ADMIN)).toHaveCount(1);
  await expect(fila(page, AGENTE)).toHaveCount(0);

  await page.goto(`/empresas/${E.id}?q=no-existe-${SUFIJO}`);
  await expect(page.getByText("Ninguna persona coincide con la búsqueda.").first()).toBeVisible();
});

test("la fila deja «Cambiar rol» a la vista y el resto va en «Más acciones»; quitar abre su confirmación", async ({ page }) => {
  await ficha(page);
  const f = fila(page, AGENTE);
  await expect(f.getByRole("button", { name: /^Cambiar rol/ })).toBeVisible();
  await expect(f.getByRole("button", { name: /^Quitar de la empresa/ })).toHaveCount(0);
  await f.getByRole("button", { name: /^Más acciones/ }).click();
  const menu = page.getByRole("menu");
  for (const nombre of ["Restablecer contraseña", "Bloquear", "Quitar de la empresa"]) await expect(menu.getByRole("menuitem", { name: nombre })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Quitar de la empresa" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toContainText("deja de tener acceso a esta empresa");
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(fila(page, AGENTE)).toHaveCount(1);
});

test("bajar al último ADMIN a AGENTE se rechaza y muestra el mensaje de la API", async ({ page }) => {
  await ficha(page);
  await fila(page, ADMIN).getByRole("button", { name: /^Cambiar rol/ }).click();
  const dialogo = page.getByRole("dialog");
  await elegir(page, "Rol", "AGENTE");
  await dialogo.getByRole("button", { name: /^Cambiar el rol/ }).click();
  await expect(dialogo.getByText("al menos un administrador")).toBeVisible();
});

test("cambiar el rol de la otra persona a ADMIN funciona, y después ya se puede bajar al primero", async ({ page }) => {
  await ficha(page);
  await fila(page, AGENTE).getByRole("button", { name: /^Cambiar rol/ }).click();
  await elegir(page, "Rol", "ADMIN");
  await page.getByRole("dialog").getByRole("button", { name: /^Cambiar el rol/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(fila(page, AGENTE)).toContainText("ADMIN");

  await fila(page, ADMIN).getByRole("button", { name: /^Cambiar rol/ }).click();
  await elegir(page, "Rol", "AGENTE");
  await page.getByRole("dialog").getByRole("button", { name: /^Cambiar el rol/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(fila(page, ADMIN)).toContainText("AGENTE");
});

test("suspender pide motivo; la ficha queda suspendida con su motivo y se puede reactivar", async ({ page }) => {
  await ficha(page);
  await page.getByRole("button", { name: "Suspender", exact: true }).click();
  const dialogo = page.getByRole("dialog");
  // Sin motivo no se puede confirmar: el campo es `required` y el diálogo no se cierra.
  await dialogo.getByRole("button", { name: "Suspender la empresa" }).click();
  await expect(dialogo).toBeVisible();
  await expect(page.getByText("Suspendida", { exact: true })).toHaveCount(0);
  await dialogo.getByLabel("Motivo (obligatorio)").fill("falta de pago de e2e");
  await dialogo.getByRole("button", { name: "Suspender la empresa" }).click();
  await expect(page.getByText("Suspendida", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("falta de pago de e2e")).toBeVisible();

  await page.getByRole("button", { name: "Reactivar", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reactivar la empresa" }).click();
  await expect(page.getByText("Activa", { exact: true })).toBeVisible();
});

test("editar el nombre vuelve a la ficha con el aviso y el nombre nuevo; el slug no se edita", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/editar`);
  await expect(page.getByLabel("Slug")).toBeDisabled();
  await page.getByRole("textbox", { name: "Nombre" }).fill(`${E.nombre} (editada)`);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${E.id}\\?r=editada$`));
  await expect(page.getByRole("status").filter({ hasText: "Cambios guardados" })).toBeVisible();
  await expect(page.getByRole("heading", { name: `${E.nombre} (editada)`, level: 1 })).toBeVisible();
});

test("una empresa que no existe da 404", async ({ page }) => {
  await page.goto(`/empresas/${randomUUID()}`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
});
