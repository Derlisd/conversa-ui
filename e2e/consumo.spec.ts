import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { limpiar, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";
import { alertasDeHoy } from "./alertas-hoy.ts";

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
 * Hace 0 logins (la sesión es la del `globalSetup`). La limpieza se acota a las seis empresas del spec.
 *   Y — 100 de 100 y Z — 130 de 100: el ROJO del techo, afirmado por el color computado.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const empresa = (clave: string) => nuevaEmpresa(`E2E Consumo ${clave} ${SUFIJO}`, `e2e-consumo-${clave.toLowerCase()}-${SUFIJO}`);
const A = empresa("Edita");
const B = empresa("Cero");
const C = empresa("Nula");
const P = empresa("Periodo");
const Y = empresa("Justo"); // 100 de 100: el umbral exacto del rojo
const Z = empresa("Pasada"); // 130 de 100: pasada del techo

test.describe.configure({ mode: "serial" });

const escalar = (sql: string) => psql(sql).trim();
/** El instante de las 00:00 del día 1 del mes en Asunción, calculado por la base (no por el código bajo prueba). */
const INICIO_DE_MES_SQL = `(date_trunc('month', now() AT TIME ZONE 'America/Asuncion') AT TIME ZONE 'America/Asuncion')`;

test.beforeAll(() => {
  sembrarEmpresa(creadas, A, 100, 86);
  sembrarEmpresa(creadas, B, 0, 3);
  sembrarEmpresa(creadas, C, 0, 5);
  psql(`UPDATE tenants SET techo_mensual = NULL WHERE id = '${C.id}';`);
  sembrarEmpresa(creadas, Y, 100, 100);
  sembrarEmpresa(creadas, Z, 100, 130);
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

/** La lista de consumo: una tabla paginada en el servidor; se la acota con la búsqueda al sufijo de ESTE spec. */
async function abrirTabla(page: Page, extra = "") {
  await page.goto(`/consumo?q=${SUFIJO}${extra}`);
  await expect(page.getByRole("heading", { name: "Consumo y techo", level: 1 })).toBeVisible();
  await expect(page.getByRole("table", { name: "Consumo por empresa" })).toBeVisible();
}
const filaDe = (page: Page, e: { nombre: string }) => page.getByRole("row").filter({ hasText: e.nombre });

test("la tabla muestra el consumo de cada empresa, y sin techo no dibuja barra", async ({ page }) => {
  await abrirTabla(page);
  const a = filaDe(page, A);
  await expect(a).toContainText("86");
  await expect(a).toContainText("86%");
  await expect(a.getByRole("meter")).toHaveAttribute("aria-valuenow", "86");
  await expect(a.getByRole("meter")).toHaveAttribute("data-nivel", "media");

  // El rojo (>= 100 %) y el tope de la barra en 100 aunque el porcentaje real sea 130.
  for (const [e, pct, texto] of [[Y, "100", "100%"], [Z, "100", "130%"]] as const) {
    const f = filaDe(page, e);
    await expect(f.getByRole("meter")).toHaveAttribute("aria-valuenow", pct);
    await expect(f.getByRole("meter")).toHaveAttribute("data-nivel", "alta");
    await expect(f).toContainText(texto);
  }
  for (const sin of [B, C]) {
    const f = filaDe(page, sin);
    await expect(f).toContainText("Sin techo");
    await expect(f.getByRole("meter")).toHaveCount(0);
    expect(await f.innerText(), "ni NaN ni Infinity").not.toMatch(/NaN|Infinity/);
  }
  // La tabla no trae formularios: el techo se cambia en la ficha de cada empresa.
  await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
});

test("filtro de uso del techo y orden viajan en la URL y los resuelve el servidor", async ({ page }) => {
  await abrirTabla(page, "&nivel=pasado");
  await expect(filaDe(page, Z)).toHaveCount(1);
  await expect(filaDe(page, Y)).toHaveCount(1);
  await expect(filaDe(page, A)).toHaveCount(0);
  await abrirTabla(page, "&nivel=sin_techo");
  await expect(filaDe(page, B)).toHaveCount(1);
  await expect(filaDe(page, Z)).toHaveCount(0);
  // Ordenar por enviados desde la cabecera: el encabezado es un botón y la URL lo recuerda.
  await abrirTabla(page);
  await page.getByRole("button", { name: /Enviados/ }).click();
  await expect(page).toHaveURL(/orden=enviados_mes&dir=asc/);
  await expect(page.getByRole("columnheader", { name: /Enviados/ })).toHaveAttribute("aria-sort", "ascending");
  // Una búsqueda sin resultados lo dice (no una tabla vacía muda).
  await page.goto("/consumo?q=zzz-no-existe-zzz");
  await expect(page.getByText("Ninguna empresa coincide con la búsqueda.").first()).toBeVisible();
});

test("la cifra va con la fuente de datos y números tabulares, no con la del cuerpo", async ({ page }) => {
  await abrirTabla(page);
  const celda = filaDe(page, A).getByRole("cell").nth(1);
  const estilo = await celda.evaluate((el) => ({ f: getComputedStyle(el.querySelector("span") ?? el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric, a: getComputedStyle(el).textAlign }));
  expect(estilo.f, "IBM Plex Mono").toContain("plex");
  expect(estilo.n).toContain("tabular-nums");
  expect(estilo.a).toBe("right");
});

test("/consumo?empresa=<id> abre esa empresa ya elegida, y el botón de 'Hoy' llega ahí de verdad", async ({ page }) => {
  // Por el camino real: la alerta de "Hoy" y su botón, no una URL escrita a mano.
  await page.goto(`/hoy?q=${SUFIJO}`);
  await expect(page.getByRole("table")).toBeVisible();
  const alerta = alertasDeHoy(page).filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" });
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
  await page.goto(`/hoy?q=${SUFIJO}`);
  await expect(page.getByRole("row").filter({ hasText: A.nombre })).toHaveCount(1);
  await expect(alertasDeHoy(page).filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" })).toHaveCount(0);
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
  await page.goto(`/hoy?q=${SUFIJO}`);
  await expect(page.getByRole("row").filter({ hasText: A.nombre })).toHaveCount(1);
  await expect(alertasDeHoy(page).filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" })).toHaveCount(0);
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
    // React 19 resetea el formulario al terminar la acción: lo escrito tiene que seguir ahí para corregirlo.
    await expect(a.getByLabel("Techo mensual (mensajes)"), `${malo}: el campo conserva lo escrito`).toHaveValue(malo);
    await expect(page.getByRole("status").filter({ hasText: "Techo guardado" })).toHaveCount(0);
  }
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`), "el techo no cambió").toBe(antes);
  expect(parches(), `ningún PATCH llegó a la API (auditoría: ${escalar(`SELECT string_agg(status::text || '@' || creado_en::text, ' | ' ORDER BY creado_en) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND metodo = 'PATCH';`)})`).toBe(parchesAntes);
});

test("la pantalla dice, con estas palabras, que el techo frena al bot y no a las personas ni a los envíos por API", async ({ page }) => {
  const NOTA = "El techo se guarda, se muestra y frena al bot: cuando una empresa lo alcanza, el bot deja de responder solo. No frena a las personas que escriben desde el panel ni los envíos por API.";
  const AYUDA = "Vacío o 0 es sin techo. Al alcanzarlo, el bot deja de responder; las personas y los envíos por API siguen.";
  // Texto COMPLETO y exacto, no una lista de frases prohibidas (una mentira reformulada la esquivaría): si alguien reescribe la nota, este test se lee y se decide.
  await abrirTabla(page);
  await expect(page.getByLabel("Techo mensual (mensajes)")).toHaveCount(0);
  await expect(page.getByText(NOTA, { exact: true })).toHaveCount(1);
  await expect(page.getByText(AYUDA, { exact: true })).toHaveCount(0);
  await abrir(page, URL_A);
  await expect(page.getByText(NOTA, { exact: true })).toHaveCount(1);
  await expect(page.getByText(AYUDA, { exact: true })).toHaveCount(1);
});

test("una sesión que vence con el formulario abierto manda a /entrar y no guarda nada (R8)", async ({ page, context, baseURL }) => {
  await abrir(page, URL_A);
  const a = tarjeta(page, A);
  const antes = escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`);
  const parchesAntes = escalar(`SELECT count(*) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND metodo = 'PATCH';`);
  // La sesión vence mientras la persona trabaja: la cookie sigue ahí (el proxy la deja pasar) pero el `exp` ya pasó.
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const vencido = [b64({ alg: "none" }), b64({ sub: "x", email: "x@example.com", tenant_id: "x", exp: 1 }), "firma"].join(".");
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: vencido, url: baseURL! }]);

  await a.getByLabel("Techo mensual (mensajes)").fill("777");
  await a.getByRole("button", { name: "Guardar techo" }).click();
  // Sin la guarda, la persona vería "Esa empresa ya no existe." (el 404 indistinguible): un mensaje que miente sobre lo que pasó.
  await expect(page).toHaveURL(/\/entrar$/);
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${A.id}';`), "el techo no cambió").toBe(antes);
  expect(escalar(`SELECT count(*) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND metodo = 'PATCH';`), "ningún PATCH salió").toBe(parchesAntes);
});

test("el selector de período es por mes calendario de Asunción, no por 30 días móviles", async ({ page }) => {
  await abrir(page, `/consumo?empresa=${P.id}`);
  const t = tarjeta(page, P);
  await expect(t.getByRole("link", { name: "Este mes" })).toHaveAttribute("aria-current", "page");
  await expect(t).toContainText("3 de 10 mensajes");
  await expect(t.getByRole("meter")).toHaveAttribute("aria-valuenow", "30");
  await expect(t).toContainText("se compara con el techo de hoy");
  // El FIN del rango es hoy (día de Asunción, calculado acá con Intl, no con el código bajo prueba): cambiar `hasta` por `desde` lo delata.
  const diaDe = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Asuncion", day: "2-digit" }).format(d);
  const hoyDia = diaDe(new Date());
  await expect(t).toContainText(new RegExp(`del 01 \\w{3} \\d{4} al ${hoyDia} \\w{3} \\d{4} \\(hasta ahora\\)`));

  await t.getByRole("link", { name: "Mes anterior" }).click();
  await expect(page).toHaveURL(new RegExp(`periodo=anterior`));
  await expect(t.getByRole("link", { name: "Mes anterior" })).toHaveAttribute("aria-current", "page");
  await expect(t).toContainText("4 de 10 mensajes");
  const finDelAnterior = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1, 3) - 1);
  await expect(t).toContainText(new RegExp(`del 01 \\w{3} \\d{4} al ${diaDe(finDelAnterior)} \\w{3} \\d{4} · se compara`));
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
  expect(html.includes("Guardar techo") && html.includes(A.nombre), "es la pantalla de consumo de A (marca propia, no el riel)").toBe(true);
  expect(html).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./); // un JWT
  expect(html).not.toMatch(/password_hash|auth_token|app_secret|smtp_pass|access_token|secreto_cifrado|webhook_verify_token/);
  expect(html).not.toMatch(/NaN|Infinity/);
});
