import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { limpiar, nuevaEmpresa, psql, sembrarEmpresa, sembrarEntrega } from "./semilla.ts";

/**
 * La pantalla de la baja de un endpoint de webhooks salientes, contra la API y la base de verdad (Task 11).
 *
 * **Los tests son SERIALES e interdependientes** (el último lee lo que la baja del anterior dejó en la base):
 * correr uno solo con `-g` da resultados que no significan nada. Se corre el ARCHIVO entero.
 *
 * Empresa A: el endpoint MUERTO (1 pendiente, 2 rendidas, 1 cancelada de antes, 1 entregada) y uno SANO sin entregas.
 * Empresa B: un endpoint ajeno con una rendida, para probar que la baja de A no lo toca y que A no lo ve.
 * Los webhooks se siembran por SQL (la API no tiene que resolver ningún destino: nadie va a entregar nada).
 *
 * Hace 0 logins. Limpieza acotada a las dos empresas del spec (webhooks, entregas y auditoría caen con ellas).
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const A = nuevaEmpresa(`E2E Webhooks A ${SUFIJO}`, `e2e-webhooks-a-${SUFIJO}`);
const B = nuevaEmpresa(`E2E Webhooks B ${SUFIJO}`, `e2e-webhooks-b-${SUFIJO}`);
const MUERTO = randomUUID();
const SANO = randomUUID();
const AJENO = randomUUID();
/** Ya dado de baja antes (con su registro) y con una pendiente que quedó: la segunda baja no puede pisar el registro. */
const VIEJO = randomUUID();
const MOTIVO_VIEJO = `baja de antes ${SUFIJO}`;
const MOTIVO_SEGUNDA = `segunda baja ${SUFIJO}`;
/** Va en la consulta de la URL sembrada: la pantalla muestra origen y ruta, nunca la consulta. */
const CENTINELA_URL = `token-${randomUUID()}`;
const MOTIVO = `el cliente cerro ese endpoint ${SUFIJO}`;
const URL_A = `/empresas/${A.id}/webhooks`;

test.describe.configure({ mode: "serial" });

function sembrarWebhookEn(tenantId: string, id: string, ruta: string) {
  psql(`INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
        VALUES ('${id}', '${tenantId}', 'https://sembrado-${SUFIJO}.example.com/${ruta}?t=${CENTINELA_URL}', 'no-es-un-secreto', '{MENSAJE_RECIBIDO}');`);
}

test.beforeAll(() => {
  for (const x of [A, B]) sembrarEmpresa(creadas, x, 0, 0);
  sembrarWebhookEn(A.id, MUERTO, "muerto");
  sembrarWebhookEn(A.id, SANO, "sano");
  sembrarWebhookEn(B.id, AJENO, "ajeno");
  sembrarWebhookEn(A.id, VIEJO, "viejo");
  sembrarEntrega(A.id, VIEJO, { estado: "PENDIENTE", intentos: 1, haceMs: 60_000 });
  psql(`UPDATE webhooks_salientes SET activo = false, baja_por = (SELECT id FROM usuarios LIMIT 1), baja_en = now() - interval '3 days', baja_motivo = '${MOTIVO_VIEJO}' WHERE id = '${VIEJO}';`);
  sembrarEntrega(A.id, MUERTO, { estado: "PENDIENTE", intentos: 1, haceMs: 60_000 });
  sembrarEntrega(A.id, MUERTO, { estado: "RENDIDA", intentos: 5, haceMs: 120_000 });
  sembrarEntrega(A.id, MUERTO, { estado: "RENDIDA", intentos: 5, haceMs: 180_000 });
  sembrarEntrega(A.id, MUERTO, { estado: "CANCELADA", intentos: 0, haceMs: 240_000 });
  sembrarEntrega(A.id, MUERTO, { estado: "ENTREGADA", intentos: 1, haceMs: 300_000 });
  sembrarEntrega(B.id, AJENO, { estado: "RENDIDA", intentos: 5, haceMs: 120_000 });
});
test.afterAll(() => limpiar(creadas));

const ficha = (page: Page, id: string) => page.locator(`[data-webhook="${id}"]`).locator("visible=true");
/** La baja se confirma en un diálogo (va a un portal, fuera de la ficha). */
const dialogo = (page: Page) => page.getByRole("dialog");
const cuenta = (page: Page, id: string, nombre: string) => ficha(page, id).locator("dt", { hasText: nombre }).locator("xpath=following-sibling::dd[1]");
const estados = (webhook: string) => psql(`SELECT estado || ':' || count(*) FROM webhook_entregas WHERE webhook_id = '${webhook}' GROUP BY estado ORDER BY estado::text;`).trim().split("\n").join(" ");

async function abrir(page: Page, url = URL_A) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible();
}

test("lista los endpoints de ESA empresa con sus contadores, y no los de otra", async ({ page }) => {
  await abrir(page);
  await expect(ficha(page, MUERTO)).toBeVisible();
  await expect(ficha(page, SANO)).toBeVisible();
  await expect(ficha(page, AJENO)).toHaveCount(0);
  await expect(cuenta(page, MUERTO, "Pendientes")).toHaveText("1");
  await expect(cuenta(page, MUERTO, "Rendidas")).toHaveText("2");
  await expect(cuenta(page, MUERTO, "Canceladas")).toHaveText("1");
  await expect(cuenta(page, SANO, "Rendidas")).toHaveText("0");
  await expect(ficha(page, MUERTO)).toContainText("Activo");
});

test("la pantalla dice qué va a pasar ANTES de la baja, y no pide una confirmación a ciegas", async ({ page }) => {
  await abrir(page);
  await expect(page.getByText("desactiva el endpoint y cancela sus entregas pendientes y rendidas").locator("visible=true")).toBeVisible();
  await ficha(page, MUERTO).getByRole("button", { name: /Dar de baja este endpoint/ }).click();
  await expect(dialogo(page)).toContainText("cancelar sus entregas pendientes (1) y rendidas (2)");
  await expect(dialogo(page)).toContainText("tu nombre, la fecha y el motivo");
  expect(await page.locator("body").innerText()).not.toMatch(/¿Está seguro|¿Estás seguro/i);
});

test("la pantalla no muestra la consulta de la URL (puede llevar un token)", async ({ page }) => {
  await abrir(page);
  expect(await page.locator("body").innerText()).not.toContain(CENTINELA_URL);
  expect(await page.content()).not.toContain(CENTINELA_URL);
});

test("el campo del motivo es obligatorio en la pantalla", async ({ page }) => {
  await abrir(page);
  await ficha(page, MUERTO).getByRole("button", { name: /Dar de baja este endpoint/ }).click();
  await expect(dialogo(page).getByLabel("Motivo (obligatorio)")).toHaveAttribute("required", "");
});

test("enviar el motivo en blanco no da de baja nada y la pantalla lo dice", async ({ page }) => {
  await abrir(page);
  await ficha(page, MUERTO).getByRole("button", { name: /Dar de baja este endpoint/ }).click();
  // Tres espacios pasan el `required` y el `minlength` del navegador: es la Server Action la que tiene que negarse.
  await dialogo(page).getByLabel("Motivo (obligatorio)").fill("   ");
  await dialogo(page).getByRole("button", { name: "Dar de baja y cancelar sus entregas" }).click();
  await expect(dialogo(page).getByRole("alert")).toContainText("Escribí el motivo de la baja");
  await expect(ficha(page, MUERTO)).toContainText("Activo");
});

test("con el motivo en blanco la base quedó intacta", () => {
  expect(psql(`SELECT activo FROM webhooks_salientes WHERE id = '${MUERTO}';`).trim()).toBe("t");
  expect(estados(MUERTO)).toBe("CANCELADA:1 ENTREGADA:1 PENDIENTE:1 RENDIDA:2");
});

test("una baja con motivo deja el endpoint dado de baja y la pantalla dice cuántas entregas se cancelaron", async ({ page }) => {
  await abrir(page);
  await ficha(page, MUERTO).getByRole("button", { name: /Dar de baja este endpoint/ }).click();
  await dialogo(page).getByLabel("Motivo (obligatorio)").fill(MOTIVO);
  await dialogo(page).getByRole("button", { name: "Dar de baja y cancelar sus entregas" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${A.id}/webhooks\\?baja=3$`));
  await expect(page.getByRole("status")).toContainText("Endpoint dado de baja. 3 entregas canceladas.");
  await expect(ficha(page, MUERTO)).toContainText("Dado de baja");
  await expect(ficha(page, MUERTO)).toHaveAttribute("data-activo", "no");
  await expect(cuenta(page, MUERTO, "Pendientes")).toHaveText("0");
  await expect(cuenta(page, MUERTO, "Rendidas")).toHaveText("0");
  await expect(cuenta(page, MUERTO, "Canceladas")).toHaveText("4");
});

test("la pantalla muestra el registro de la baja: el motivo que se escribió, cuándo y por quién (el id del usuario, no un nombre)", async ({ page }) => {
  await abrir(page);
  const registro = ficha(page, MUERTO).locator("p", { hasText: "Dado de baja" });
  await expect(registro).toContainText(`Motivo: ${MOTIVO}`);
  const quien = psql(`SELECT baja_por FROM webhooks_salientes WHERE id = '${MUERTO}';`).trim();
  expect(quien).toMatch(/^[0-9a-f-]{36}$/);
  await expect(registro).toContainText(`por el usuario ${quien}`);
  await expect(registro).toContainText(/\d{1,2} \w{3} \d{4}/);
});

test("un endpoint ya dado de baja con entregas que quedaron dice qué va a pasar de verdad, y su registro de antes se ve", async ({ page }) => {
  await abrir(page);
  await expect(ficha(page, VIEJO)).toContainText(`Motivo: ${MOTIVO_VIEJO}`);
  await ficha(page, VIEJO).getByRole("button", { name: /Cancelar las entregas que le quedan/ }).click();
  const texto = await dialogo(page).innerText();
  expect(texto).toContain("Este endpoint ya está dado de baja");
  expect(texto).not.toContain("desactivar");
});

test("dar de baja una segunda vez cancela lo que quedaba y NO pisa el registro de la primera", async ({ page }) => {
  await abrir(page);
  await ficha(page, VIEJO).getByRole("button", { name: /Cancelar las entregas que le quedan/ }).click();
  await dialogo(page).getByLabel("Motivo (obligatorio)").fill(MOTIVO_SEGUNDA);
  await dialogo(page).getByRole("button", { name: "Cancelar sus entregas" }).click();
  await expect(page).toHaveURL(new RegExp(`baja=1$`));
  await expect(ficha(page, VIEJO)).toContainText(`Motivo: ${MOTIVO_VIEJO}`);
  await expect(ficha(page, VIEJO)).not.toContainText(MOTIVO_SEGUNDA);
  expect(psql(`SELECT baja_motivo FROM webhooks_salientes WHERE id = '${VIEJO}';`).trim()).toBe(MOTIVO_VIEJO);
});

test("lo que la baja dejó en la base: quién, cuándo y por qué, y sólo en lo que correspondía", () => {
  expect(psql(`SELECT activo FROM webhooks_salientes WHERE id = '${MUERTO}';`).trim()).toBe("f");
  expect(psql(`SELECT baja_motivo FROM webhooks_salientes WHERE id = '${MUERTO}';`).trim()).toBe(MOTIVO);
  expect(psql(`SELECT (baja_por IS NOT NULL AND baja_en IS NOT NULL) FROM webhooks_salientes WHERE id = '${MUERTO}';`).trim()).toBe("t");
  expect(estados(MUERTO)).toBe("CANCELADA:4 ENTREGADA:1");
  // Las tres entregas que canceló ESTA baja llevan el motivo y autor; la ENTREGADA y la cancelada de antes, no.
  expect(psql(`SELECT count(*) FROM webhook_entregas WHERE webhook_id = '${MUERTO}' AND cancelada_motivo = '${MOTIVO}' AND cancelada_por IS NOT NULL;`).trim()).toBe("3");
});

test("la baja no tocó el endpoint sano de la empresa ni el de otra empresa", async ({ page }) => {
  expect(psql(`SELECT activo FROM webhooks_salientes WHERE id = '${SANO}';`).trim()).toBe("t");
  expect(psql(`SELECT activo FROM webhooks_salientes WHERE id = '${AJENO}';`).trim()).toBe("t");
  expect(estados(AJENO)).toBe("RENDIDA:1");
  await abrir(page);
  await expect(ficha(page, SANO)).toContainText("Activo");
});

test("un endpoint dado de baja y sin nada que cancelar ya no ofrece la baja", async ({ page }) => {
  await abrir(page);
  await expect(ficha(page, MUERTO).getByText("Dar de baja este endpoint")).toHaveCount(0);
  await expect(ficha(page, SANO).getByText("Dar de baja este endpoint")).toBeVisible();
});

test("un aviso inventado en la URL no dibuja nada", async ({ page }) => {
  await abrir(page, `${URL_A}?baja=<b>9</b>`);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("una empresa que no existe da 404, no una lista vacía", async ({ page }) => {
  // No se afirma el status HTTP: en desarrollo `notFound()` ya con el stream abierto responde 200 con la pantalla de 404 (patrón de entregas.spec).
  await page.goto(`/empresas/${randomUUID()}/webhooks`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toHaveCount(0);
});
