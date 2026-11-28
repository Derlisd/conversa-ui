import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { limpiar, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";

/**
 * Consumo y techo contra la API y la base de verdad (Task 12).
 *
 *   A — techo 100, 86 mensajes este mes  -> "86 de 100", barra al 86% en atención. La empresa que se EDITA.
 *   B — techo 0 (ilimitado), 3 mensajes  -> "Sin techo", nunca roja
 *   C — techo null, 5 mensajes           -> "Sin techo"
 *   P — techo 10: 3 mensajes este mes y 4 el último minuto del mes anterior -> el selector de período
 *
 * **Los tests son SERIALES e interdependientes** (A cambia de 100 a 200 a null a 0): correr uno con `-g`
 * da resultados que no significan nada. Se corre el ARCHIVO entero.
 *
 * Hace 0 logins (la sesión es la del `globalSetup`). La limpieza se acota a las cuatro empresas del spec.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const empresa = (clave: string) => nuevaEmpresa(`E2E Consumo ${clave} ${SUFIJO}`, `e2e-consumo-${clave.toLowerCase()}-${SUFIJO}`);
const A = empresa("Edita");
const B = empresa("Cero");
const C = empresa("Nula");
const P = empresa("Periodo");

test.describe.configure({ mode: "serial" });

const escalar = (sql: string) => psql(sql).trim();
/** El instante de las 00:00 del día 1 del mes en Asunción, calculado por la base (no por el código bajo prueba). */
const INICIO_DE_MES_SQL = `(date_trunc('month', now() AT TIME ZONE 'America/Asuncion') AT TIME ZONE 'America/Asuncion')`;

test.beforeAll(() => {
  sembrarEmpresa(creadas, A, 100, 86);
  sembrarEmpresa(creadas, B, 0, 3);
  sembrarEmpresa(creadas, C, 0, 5);
  psql(`UPDATE tenants SET techo_mensual = NULL WHERE id = '${C.id}';`);
  sembrarEmpresa(creadas, P, 10, 7);
  // 4 de los 7 caen UN MINUTO antes de que empiece el mes: con 30 días móviles contarían como "este mes".
  psql(`UPDATE mensajes SET fecha = ${INICIO_DE_MES_SQL} - interval '1 minute'
        WHERE id IN (SELECT id FROM mensajes WHERE tenant_id = '${P.id}' LIMIT 4);`);
});
test.afterAll(() => limpiar(creadas));

const URL_A = `/consumo?empresa=${A.id}`;
const tarjeta = (page: Page, e: { nombre: string }) => page.getByRole("listitem", { name: e.nombre });

/** La pantalla correcta de verdad: el título propio Y la lista de empresas. El riel y "Consumo" sueltos los trae hasta un 404. */
async function abrir(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Consumo y techo", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Empresas" })).toBeVisible();
}

/** `rgb(...)` de un token del sistema de diseño, resuelto en la página (nunca un hex copiado acá). */
const colorDeToken = (page: Page, token: string) =>
  page.evaluate((t) => {
    const sonda = document.createElement("span");
    sonda.style.color = `var(${t})`;
    document.body.append(sonda);
    const c = getComputedStyle(sonda).color;
    sonda.remove();
    return c;
  }, token);
const colorDeBarra = (t: Locator) => t.getByRole("meter").locator("span").evaluate((el) => getComputedStyle(el).backgroundColor);

test("muestra consumo y techo de cada empresa, y sin techo no dibuja barra", async ({ page }) => {
  await abrir(page, "/consumo");
  const a = tarjeta(page, A);
  await expect(a).toContainText("86 de 100 mensajes");
  await expect(a).toContainText("86%");
  const meter = a.getByRole("meter");
  await expect(meter).toHaveAttribute("aria-valuenow", "86");
  expect(await colorDeBarra(a), "86% está en atención").toBe(await colorDeToken(page, "--atencion"));

  for (const sin of [B, C]) {
    const t = tarjeta(page, sin);
    await expect(t).toContainText("Sin techo");
    await expect(t.getByRole("meter")).toHaveCount(0);
    expect(await t.innerText(), "ni porcentaje, ni NaN ni Infinity").not.toMatch(/%|NaN|Infinity|de 0\b/);
  }
  await expect(tarjeta(page, B)).toContainText("3 mensajes enviados");
  await expect(tarjeta(page, C)).toContainText("5 mensajes enviados");
  // Sin `?empresa=`, ninguna tarjeta trae formulario: se elige primero.
  await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
});

test("la cifra va con la fuente de datos y números tabulares, no con la del cuerpo", async ({ page }) => {
  await abrir(page, "/consumo");
  const cifra = tarjeta(page, A).locator("p", { hasText: "86 de 100 mensajes" });
  const estilo = await cifra.evaluate((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric }));
  expect(estilo.f, "IBM Plex Mono").toContain("plex");
  expect(estilo.n).toContain("tabular-nums");
});

test("/consumo?empresa=<id> abre esa empresa ya elegida, y el botón de 'Hoy' llega ahí de verdad", async ({ page }) => {
  // Por el camino real: la alerta de "Hoy" y su botón, no una URL escrita a mano.
  await page.goto("/hoy");
  await expect(page.getByRole("table")).toBeVisible();
  const alerta = page.getByRole("listitem").filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" });
  await alerta.getByRole("link", { name: "Ampliar techo" }).click();
  await expect(page).toHaveURL(new RegExp(`/consumo\\?empresa=${A.id}$`));
  await expect(page.getByRole("heading", { name: "Consumo y techo", level: 1 })).toBeVisible();

  // La elegida es A: SU tarjeta tiene el formulario con SU techo, y las demás no.
  const a = tarjeta(page, A);
  await expect(a.getByLabel("Techo mensual (mensajes)")).toHaveValue("100");
  await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(1);
  await expect(tarjeta(page, B).getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
  await expect(a.getByRole("navigation", { name: "Período" })).toBeVisible();

  // Y con otra empresa en el parámetro, abre ESA y no la primera de la lista.
  await abrir(page, `/consumo?empresa=${B.id}`);
  await expect(tarjeta(page, B).getByLabel("Techo mensual (mensajes)")).toHaveValue("0");
  await expect(tarjeta(page, A).getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
});

test("una empresa que no es de la lista, o un id que no es UUID, da 404 y no abre otra", async ({ page }) => {
  for (const malo of [randomUUID(), "no-es-un-uuid"]) {
    await page.goto(`/consumo?empresa=${malo}`);
    await expect(page.getByRole("heading", { name: "No encontramos eso" })).toBeVisible();
    await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
  }
});

test("ampliar el techo cambia el número y la barra, y la alerta de 'Hoy' se va", async ({ page }) => {
  await abrir(page, URL_A);
  const a = tarjeta(page, A);
  await a.getByLabel("Techo mensual (mensajes)").fill("200");
  await a.getByRole("button", { name: "Guardar techo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toBeVisible();
  await expect(a).toContainText("86 de 200 mensajes");
  await expect(a).toContainText("43%");
  await expect(a.getByRole("meter")).toHaveAttribute("aria-valuenow", "43");
  expect(await colorDeBarra(a), "43% ya no es atención: verde").toBe(await colorDeToken(page, "--bien"));
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`)).toBe("200");

  // La alerta de la pantalla principal depende de ese número.
  await page.goto("/hoy");
  await expect(page.getByRole("row").filter({ hasText: A.nombre })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" })).toHaveCount(0);
});

test("poner null como techo (el campo vacío) lo deja sin techo", async ({ page }) => {
  await abrir(page, URL_A);
  const a = tarjeta(page, A);
  await a.getByLabel("Techo mensual (mensajes)").fill("");
  await a.getByRole("button", { name: "Guardar techo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toBeVisible();
  await expect(a).toContainText("Sin techo");
  await expect(a).toContainText("86 mensajes enviados");
  await expect(a.getByRole("meter")).toHaveCount(0);
  expect(escalar(`SELECT techo_mensual IS NULL FROM tenants WHERE id = '${A.id}';`)).toBe("t");
});

test("poner 0 también es sin techo, y la pantalla lo dice así", async ({ page }) => {
  await abrir(page, URL_A);
  const a = tarjeta(page, A);
  await a.getByLabel("Techo mensual (mensajes)").fill("0");
  await a.getByRole("button", { name: "Guardar techo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toBeVisible();
  await expect(a).toContainText("Sin techo");
  await expect(a.getByRole("meter")).toHaveCount(0);
  expect(await a.innerText(), "el 0 no se lee al revés: ni 'de 0', ni %, ni NaN").not.toMatch(/%|de 0\b|NaN|Infinity/);
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`)).toBe("0");
  // Con 86 mensajes y techo 0, "Hoy" no la pinta de rojo: no hay alerta de techo para ella.
  await page.goto("/hoy");
  await expect(page.getByRole("row").filter({ hasText: A.nombre })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" })).toHaveCount(0);
});

test("un techo negativo se rechaza antes de mandarlo: ni cambia el techo ni llega nada a la API", async ({ page }) => {
  await abrir(page, URL_A);
  const antes = escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`);
  // Cada request a /operador deja una fila de auditoría: si la acción mandara el PATCH, habría una más.
  const parches = () => escalar(`SELECT count(*) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND metodo = 'PATCH';`);
  const parchesAntes = parches();
  expect(Number(parchesAntes), "el spec ya hizo PATCH válidos: el conteo mide algo").toBeGreaterThanOrEqual(3);

  const a = tarjeta(page, A);
  // El `alert` del route announcer de Next también existe (y su texto, el título de la página, dice "techo"): se acota a la tarjeta y al mensaje.
  for (const [malo, mensaje] of [["-5", "no puede ser negativo"], ["1,5", "número entero"], ["diez", "número entero"]]) {
    await a.getByLabel("Techo mensual (mensajes)").fill(malo);
    await a.getByRole("button", { name: "Guardar techo" }).click();
    await expect(a.getByRole("alert"), malo).toContainText(mensaje);
    await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toHaveCount(0);
  }
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`), "el techo no cambió").toBe(antes);
  expect(parches(), `ningún PATCH llegó a la API (auditoría: ${escalar(`SELECT string_agg(status::text || '@' || creado_en::text, ' | ' ORDER BY creado_en) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND metodo = 'PATCH';`)})`).toBe(parchesAntes);
});

test("la pantalla dice que el techo no corta nada todavía, y no lo presenta como un límite activo", async ({ page }) => {
  // Sin empresa elegida no hay formulario (cuyo texto de ayuda también lo dice): la nota tiene que estar sola, en la pantalla.
  await abrir(page, "/consumo");
  await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
  await expect(page.getByText("todavía no corta ningún envío", { exact: false })).toHaveCount(1);
  await abrir(page, URL_A);
  await expect(page.getByText("todavía no corta ningún envío", { exact: false })).toHaveCount(2); // la nota y la ayuda del campo
  const cuerpo = (await page.locator("main").innerText()).toLowerCase();
  for (const mentira of ["bloquea", "se bloquea", "límite activo", "no podrá enviar", "no podrá mandar", "se frena"]) {
    expect(cuerpo, mentira).not.toContain(mentira);
  }
});

test("el selector de período es por mes calendario de Asunción, no por 30 días móviles", async ({ page }) => {
  await abrir(page, `/consumo?empresa=${P.id}`);
  const t = tarjeta(page, P);
  await expect(t.getByRole("link", { name: "Este mes" })).toHaveAttribute("aria-current", "page");
  await expect(t).toContainText("3 de 10 mensajes");
  await expect(t.getByRole("meter")).toHaveAttribute("aria-valuenow", "30");
  await expect(t).toContainText("se compara con el techo de hoy");

  await t.getByRole("link", { name: "Mes anterior" }).click();
  await expect(page).toHaveURL(new RegExp(`periodo=anterior`));
  await expect(t.getByRole("link", { name: "Mes anterior" })).toHaveAttribute("aria-current", "page");
  await expect(t).toContainText("4 de 10 mensajes");
  await expect(t.getByRole("meter")).toHaveAttribute("aria-valuenow", "40");

  // Cambiar el techo desde el mes anterior no te saca de ese período.
  await t.getByLabel("Techo mensual (mensajes)").fill("20");
  await t.getByRole("button", { name: "Guardar techo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toBeVisible();
  await expect(page).toHaveURL(/periodo=anterior/);
  await expect(t).toContainText("4 de 20 mensajes");
});

test("nada de lo servido es un secreto ni un 'undefined'", async ({ page }) => {
  const respuesta = await page.goto(URL_A);
  const html = await respuesta!.text();
  expect(html).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./); // un JWT
  expect(html).not.toMatch(/password_hash|auth_token|app_secret|smtp_pass|access_token|secreto_cifrado|webhook_verify_token/);
  expect(html).not.toMatch(/NaN|Infinity/);
});
