import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { psql } from "./semilla.ts";

/**
 * Panel de ruteo, contra la API y la base de verdad, con la sesión del ADMIN del global-setup (0 logins). Semilla liviana: no siembra
 * nada (el ruteo arranca apagado y sin vendedores); lo que crea la pantalla (un equipo, una ausencia) se borra POR ID en el `afterAll`.
 * Serial: el segundo test usa lo que dejó el primero. No activa el ruteo (depende de Chatwoot y de `RUTEO_HABILITADO` del servidor).
 */
test.use({ storageState: "e2e/.auth/admin.json" });
test.describe.configure({ mode: "serial" });

const { tenantId } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { tenantId: string };
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tenantId)) throw new Error("admin-datos.json: tenantId que no es un UUID");
const S = randomUUID().slice(0, 6);
const clave = `e2e${S}`;
const motivo = `Vacaciones ${S}`;

test.afterAll(() => {
  // Acotado a la empresa del ADMIN y a lo que esta corrida creó (clave y motivo únicos).
  psql(`DELETE FROM ruteo_ausencias WHERE tenant_id = '${tenantId}' AND motivo = '${motivo}';`);
  psql(`DELETE FROM ruteo_equipo_miembros WHERE equipo_id IN (SELECT id FROM ruteo_equipos WHERE tenant_id = '${tenantId}' AND clave = '${clave}');`);
  psql(`DELETE FROM ruteo_equipos WHERE tenant_id = '${tenantId}' AND clave = '${clave}';`);
});

test("las pestañas del ruteo llevan a cada pantalla y la configuración dice qué falta", async ({ page }) => {
  await page.goto("/ruteo");
  await expect(page.getByRole("heading", { name: "Ruteo de conversaciones", level: 1 })).toBeVisible();
  const pestanas = page.getByRole("navigation", { name: "Secciones del ruteo" });
  for (const n of ["Configuración", "Vendedores", "Equipos", "Ausencias", "Transición", "Tablero"]) await expect(pestanas.getByRole("link", { name: n })).toBeVisible();
  await expect(page.getByRole("button", { name: /Activar el ruteo|Desactivar el ruteo/ })).toBeVisible();
  await pestanas.getByRole("link", { name: "Tablero" }).click();
  await expect(page.getByRole("heading", { name: "Tablero", level: 1 })).toBeVisible();
});

test("el admin crea un equipo, lo busca y se ve en la lista", async ({ page }) => {
  await page.goto("/ruteo/equipos");
  await page.getByRole("button", { name: "Nuevo equipo" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel(/Clave/).fill(clave);
  await d.getByLabel(/^Nombre/).fill(`Equipo ${S}`);
  await d.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByText(`Equipo ${S}`).first()).toBeVisible();
  await page.goto(`/ruteo/equipos?q=${clave}`);
  await expect(page.getByText(`Equipo ${S}`).first()).toBeVisible();
  await page.goto("/ruteo/equipos?q=zzzninguno");
  await expect(page.getByText("Ningún equipo coincide con la búsqueda.").first()).toBeVisible();
});

test("cargar una ausencia en el último día no corre la fecha al editar", async ({ page }) => {
  await page.goto("/ruteo/ausencias");
  await page.getByRole("button", { name: "Cargar ausencia" }).first().click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Persona").selectOption({ index: 1 });
  await d.getByLabel(/Desde el día/).fill("2030-12-30");
  await d.getByLabel(/Hasta el día/).fill("2030-12-31");
  await d.getByLabel("Motivo").fill(motivo);
  await d.getByRole("button", { name: "Cargar ausencia" }).click();
  await expect(page.getByText(motivo).first()).toBeVisible();
  await page.getByRole("button", { name: /Editar la ausencia de/ }).first().click();
  await expect(page.getByRole("dialog").getByLabel(/Desde el día/)).toHaveValue("2030-12-30");
  await expect(page.getByRole("dialog").getByLabel(/Hasta el día/)).toHaveValue("2030-12-31");
});
