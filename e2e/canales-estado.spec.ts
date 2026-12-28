import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { limpiar, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";

/**
 * El estado del canal SE MUESTRA (revisión final, C1): un canal desconectado, uno que no se puede sondear y uno con la
 * medición vencida no se dibujan como un canal sano. "Hoy" y la pantalla de canales hablan igual (mismo chip).
 *
 * Una empresa con cinco canales: CONECTADO vigente (el único sano), DESCONECTADO vigente, NO_SONDEABLE vigente y
 * CONECTADO con la medición de hace un día (rancia). Hace 0 logins.
 */
const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const E = nuevaEmpresa(`E2E Estado ${SUFIJO}`, `e2e-estado-${SUFIJO}`);
const ids = { sano: `ok-${SUFIJO}`, caido: `caido-${SUFIJO}`, nosonda: `nosonda-${SUFIJO}`, rancio: `rancio-${SUFIJO}`, cred: `cred-${SUFIJO}` };

test.beforeAll(() => {
  sembrarEmpresa(creadas, E, 0, 1, 0);
  // El canal que siembra `sembrarEmpresa` queda sin medir: se lo saca para que la ficha sea de estos cuatro.
  psql(`DELETE FROM mensajes WHERE tenant_id = '${E.id}'; DELETE FROM conversaciones WHERE tenant_id = '${E.id}'; DELETE FROM canales WHERE tenant_id = '${E.id}';`);
  const canal = (id: string, estado: string, hace: string) =>
    `INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas, ultimo_chequeo, ultimo_chequeo_en, ultimo_chequeo_cambio_en)
     VALUES ('${randomUUID()}', '${E.id}', 'WHATSAPP', 'META_CLOUD', '${id}', 'no-es-una-credencial', '${estado}', now() - interval '${hace}', now() - interval '${hace}');`;
  psql(
    [canal(ids.sano, "CONECTADO", "1 minute"), canal(ids.caido, "DESCONECTADO", "1 minute"), canal(ids.nosonda, "NO_SONDEABLE", "1 minute"), canal(ids.rancio, "CONECTADO", "1 day"), canal(ids.cred, "CREDENCIAL_RECHAZADA", "1 minute")].join("\n"),
  );
});
test.afterAll(() => limpiar(creadas));

const ficha = (page: Page, identificador: string) => page.getByRole("listitem").filter({ hasText: identificador });

test("la pantalla de canales dice el estado de cada canal, y sólo el vigente y bueno es verde", async ({ page }) => {
  await page.goto(`/empresas/${E.id}/canales`);
  await expect(page.getByRole("list", { name: "Canales" }).getByRole("listitem")).toHaveCount(5);
  await expect(ficha(page, ids.sano)).toContainText("conectado");
  await expect(ficha(page, ids.sano)).not.toContainText("no se puede saber");
  await expect(ficha(page, ids.caido)).toContainText("desconectado, según el proveedor");
  await expect(ficha(page, ids.caido)).toContainText("! WA");
  await expect(ficha(page, ids.nosonda)).toContainText("no se puede sondear");
  await expect(ficha(page, ids.nosonda)).toContainText("? WA");
  await expect(ficha(page, ids.cred)).toContainText("el proveedor rechazó nuestras credenciales");
  await expect(ficha(page, ids.cred)).toContainText("! WA");
  await expect(ficha(page, ids.rancio)).toContainText("medición vencida");
  await expect(ficha(page, ids.rancio)).toContainText("? WA");

  const verde = (id: string) => ficha(page, id).locator("span[title^='WhatsApp']").evaluate((e) => getComputedStyle(e).color);
  const bien = await page.evaluate(() => {
    const t = document.createElement("i");
    t.style.color = "var(--bien)";
    document.body.append(t);
    return getComputedStyle(t).color;
  });
  expect(await verde(ids.sano)).toBe(bien);
  for (const id of [ids.caido, ids.nosonda, ids.rancio, ids.cred]) expect(await verde(id)).not.toBe(bien);
});

test("'Hoy' dibuja la fila de la empresa con los mismos estados que la pantalla de canales", async ({ page }) => {
  await page.goto(`/hoy?q=${encodeURIComponent(E.nombre)}`);
  const fila = page.getByRole("row").filter({ hasText: E.nombre });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText("desconectado, según el proveedor");
  await expect(fila).toContainText("el proveedor no se puede sondear");
  await expect(fila).toContainText("medición vencida");
  await expect(fila).toContainText("el proveedor rechazó nuestras credenciales");
  const alerta = page.getByRole("list", { name: "Necesita tu atención" }).getByRole("list").getByRole("listitem").filter({ hasText: E.nombre });
  await expect(alerta.filter({ hasText: "rechazó las credenciales" })).toHaveCount(1);
  await expect(alerta.getByRole("link", { name: "Renovar credenciales" })).toHaveAttribute("href", `/empresas/${E.id}/canales`);
  // El canal rancio hace saltar la alerta de la sonda (no es de ninguna empresa): el encabezado no puede decir que nada
  // necesita atención con un "Urgente" abajo.
  await expect(page.getByRole("list", { name: "Necesita tu atención" })).toContainText("No hay una medición reciente");
  // Visible: mientras llega la página, Next deja unos milisegundos una copia oculta del encabezado.
  await expect(page.locator("h1 + p").filter({ visible: true })).toContainText("servicio");
});
