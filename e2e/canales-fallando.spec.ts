import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { limpiar, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";
import { alertasDeHoy } from "./alertas-hoy.ts";

/**
 * "Ver canales" tiene que llegar a una pantalla que muestre lo que la alerta afirma (Task 13, Step 6).
 *
 * La alerta dice "Un canal de X está fallando"; la pantalla de canales listaba todos iguales. Acá la
 * empresa F tiene DOS canales de WhatsApp —uno con un mensaje fallido hoy, otro sano—, así que "marca
 * el canal que falla" quiere decir marcar ESE y no el otro; y G tiene uno sano, para que la marca no
 * sea algo que la pantalla ponga siempre.
 *
 * Mismo lenguaje que "Hoy" (`componentes/chip-canal.tsx`): se compara el color COMPUTADO del chip contra
 * el de la tabla de "Hoy" y contra el token `--mal` resuelto, nunca el nombre de una clase.
 *
 * Hace 0 logins. Limpieza acotada a las dos empresas que este spec siembra (los canales caen con ellas).
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const F = nuevaEmpresa(`E2E CanalFalla F ${SUFIJO}`, `e2e-canalfalla-f-${SUFIJO}`);
const G = nuevaEmpresa(`E2E CanalFalla G ${SUFIJO}`, `e2e-canalfalla-g-${SUFIJO}`);
const ROTO = `sembrado-${F.id.slice(0, 8)}`; // lo pone sembrarEmpresa: el canal con el mensaje fallido
const SANO = `sano-${SUFIJO}`;

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  sembrarEmpresa(creadas, F, 0, 1, 1);
  sembrarEmpresa(creadas, G, 0, 1, 0);
  psql(`INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas)
        VALUES ('${randomUUID()}', '${F.id}', 'WHATSAPP', 'META_CLOUD', '${SANO}', 'no-es-una-credencial');`);
});
test.afterAll(() => limpiar(creadas));

const ficha = (page: Page, identificador: string) => page.getByRole("listitem").filter({ hasText: identificador });

/** El color de `elemento` y el de `var(--mal)` en esta misma página, ya resueltos por el navegador. */
async function colores(page: Page, chip: import("@playwright/test").Locator) {
  const color = await chip.evaluate((e) => getComputedStyle(e).color);
  const mal = await page.evaluate(() => {
    const t = document.createElement("i");
    t.style.color = "var(--mal)";
    document.body.append(t);
    const c = getComputedStyle(t).color;
    t.remove();
    return c;
  });
  return { color, mal };
}

test("el botón de la alerta lleva a los canales, y el que falla está marcado y el otro no", async ({ page }) => {
  // El chip roto de "Hoy": la vara contra la que se mide el de la pantalla de canales.
  await page.goto(`/hoy?q=${encodeURIComponent(F.nombre)}`);
  await expect(page.getByRole("table")).toBeVisible();
  const alerta = alertasDeHoy(page).filter({ hasText: F.nombre }).filter({ hasText: "Un canal de" });
  await expect(alerta).toHaveCount(1);
  const chipHoy = page.getByRole("row").filter({ hasText: F.nombre }).locator("span[title*='fallando']");
  await expect(chipHoy).toHaveCount(1);
  const hoy = await colores(page, chipHoy);
  expect(hoy.color).toBe(hoy.mal);

  await alerta.getByRole("link", { name: "Ver canales" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${F.id}/canales$`));
  // Que sea la pantalla de canales DE F, no otra: el barrido siguiente corre sobre ella.
  await expect(page.getByRole("heading", { name: "Canales", level: 1 })).toBeVisible();
// Los canales son los ítems de primer nivel: la lista de plantillas de cada ficha tiene sus propios ítems.
  await expect(page.getByRole("list", { name: "Canales" }).locator(":scope > li")).toHaveCount(2);

  const roto = ficha(page, ROTO);
  const sano = ficha(page, SANO);
  await expect(roto).toHaveCount(1);
  await expect(sano).toHaveCount(1);

  // Lo dice sin depender del color...
  await expect(roto).toContainText("(fallando");
  await expect(roto).toContainText("mensajes fallidos en las últimas 24 horas");
  await expect(sano).not.toContainText("fallando");
  // ...y con el mismo color que "Hoy": el token --mal, no una clase que se llame parecido.
  const chipRoto = roto.locator("span[title*='fallando']");
  await expect(chipRoto).toHaveCount(1);
  const enCanales = await colores(page, chipRoto);
  expect(enCanales.color).toBe(enCanales.mal);
  expect(enCanales.color).toBe(hoy.color);
  const chipSano = sano.locator("span[title^='WhatsApp']");
  await expect(chipSano).toHaveCount(1);
  expect((await colores(page, chipSano)).color).not.toBe(enCanales.mal);
});

test("una empresa sin canal fallando no tiene ninguna marca", async ({ page }) => {
  await page.goto(`/empresas/${G.id}/canales`);
  await expect(page.getByRole("heading", { name: "Canales", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Canales" }).locator(":scope > li")).toHaveCount(1);
  await expect(page.locator("span[title*='fallando']")).toHaveCount(0);
  await expect(page.getByText("fallando")).toHaveCount(0);
  await expect(page.getByText("mensajes fallidos")).toHaveCount(0);
});
