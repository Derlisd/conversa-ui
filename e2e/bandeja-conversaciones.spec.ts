import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { cookieDeSesion, limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarBandeja, sembrarEmpresa, sembrarEntrante, sembrarPersona, type PersonaSembrada } from "./semilla.ts";

/**
 * La bandeja propia de punta a punta: pantalla, API, base y tiempo real de verdad.
 *
 * **Sólo corre con `E2E_BANDEJA=1`** (si no, se salta entero): necesita una API con la bandeja, y la viva puede no tenerla.
 *
 * Cómo correrlo (0 logins gastados por el spec: las sesiones las firma `cookieDeSesion`; el `globalSetup` gasta 2):
 *   1. API desechable (en el repo de la API): compilar aparte, para no pisar `dist/`:
 *      `./node_modules/.bin/tsc -p tsconfig.build.json --outDir dist-tmp --tsBuildInfoFile dist-tmp/.tsbuildinfo`, y
 *      `PORT=3101 node dist-tmp/main`
 *   2. Consola aparte (otro `distDir`, para no chocar con `pnpm dev`):
 *      `NEXT_DIST_DIR=.next-bandeja API_URL=http://localhost:3101/api/v1 pnpm exec next dev -p 3001`
 *   3. `E2E_BANDEJA=1 API_URL=http://localhost:3101/api/v1 CONSOLA_URL=http://localhost:3001 pnpm exec playwright test e2e/bandeja-conversaciones.spec.ts`
 *   4. Apagar todo, borrar `dist-tmp` y `.next-bandeja`, y revertir `tsconfig.json` (Next lo reescribe).
 * La API desechable comparte Redis y base con la viva: correrla poco tiempo.
 *
 * Los tests son SERIALES: cada uno sigue con las conversaciones como las dejó el anterior. El canal tiene credenciales de mentira:
 * ningún mensaje le llega a nadie. Las sesiones no se imprimen ni entran en un matcher.
 */

const SUFIJO = randomUUID().slice(0, 8);
const API = process.env.API_URL ?? "http://localhost:3101/api/v1";
const creadas: string[] = [];
const emails: string[] = [];
const E = nuevaEmpresa(`E2E Conversaciones ${SUFIJO}`, `e2e-conversaciones-${SUFIJO}`);
const [UNO, DOS, TRES, VENCIDA] = ["Cliente uno", "Cliente dos", "Cliente tres", "Cliente cuatro"];
let datos: ReturnType<typeof sembrarBandeja>;

test.describe.configure({ mode: "serial" });
test.skip(process.env.E2E_BANDEJA !== "1", "Sólo con E2E_BANDEJA=1 y una API con la bandeja (ver el encabezado).");

test.beforeAll(() => {
  datos = sembrarBandeja(creadas, emails, E, [
    { nombre: UNO, hace: "10 minutes" },
    { nombre: DOS, hace: "3 hours" },
    { nombre: TRES, hace: "23 hours" },
    { nombre: VENCIDA, hace: "30 hours" },
  ]);
});
test.afterAll(() => {
  limpiar(creadas);
  limpiarPersonas(emails);
});

const cookieDe = (p: PersonaSembrada) => cookieDeSesion({ ...p, tenantId: E.id });
const abiertos: BrowserContext[] = [];
/** Un navegador aparte, con la sesión de esa persona. Ancho: con menos, las acciones van en un menú. */
async function entrarComo(browser: Browser, p: PersonaSembrada | null, opciones: Parameters<Browser["newContext"]>[0] = {}) {
  const contexto = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1600, height: 900 }, ...opciones });
  abiertos.push(contexto);
  if (p) await contexto.addCookies([cookieDe(p)]);
  return contexto;
}
test.afterEach(async () => {
  await Promise.all(abiertos.splice(0).map((c) => c.close()));
});

async function abrir(contexto: BrowserContext, ruta: string) {
  const page = await contexto.newPage();
  // La primera visita compila la página.
  await page.goto(ruta, { timeout: 90_000 });
  return page;
}
const lista = (page: Page) => page.getByRole("region", { name: "Conversaciones" });
const fila = (page: Page, nombre: string) => lista(page).locator("[data-fila]").filter({ hasText: nombre });
const hilo = (page: Page) => page.getByRole("log", { name: "Mensajes" });
const mensaje = (page: Page) => page.getByRole("textbox", { name: "Mensaje para el cliente" });
const acciones = (page: Page) => page.getByRole("group", { name: "Acciones de la conversación" });
const conversacion = (i: number, pestania = "mias") => `/bandeja?p=${pestania}&c=${datos.ids[i]}`;

test("el agente ve Sin asignar ordenada por prioridad y abre la primera", async ({ browser }) => {
  const page = await abrir(await entrarComo(browser, datos.agente), "/bandeja");
  await page.getByRole("navigation", { name: "Pestañas" }).getByRole("button", { name: /^Sin asignar/ }).click();
  // Primero la que está por perder la ventana; después, por espera.
  await expect(lista(page).locator("[data-fila]")).toContainText([TRES, VENCIDA, DOS, UNO]);
  await expect(fila(page, TRES)).toContainText("para escribirle");
  await lista(page).locator("[data-fila]").first().click();
  await expect(page.getByRole("heading", { name: TRES }).first()).toBeVisible();
  await expect(hilo(page)).toContainText(`Consulta de ${TRES}`);
});

test("toma, responde y ve su mensaje con su nombre; el canal de mentira lo deja Falló con Reintentar", async ({ browser }) => {
  const page = await abrir(await entrarComo(browser, datos.agente), conversacion(0, "sin_asignar"));
  await acciones(page).getByRole("button", { name: "Tomar" }).click();
  await expect(acciones(page).getByRole("button", { name: "Tomar" })).toHaveCount(0);
  await mensaje(page).fill("Hola, ya lo miro");
  await mensaje(page).press("Enter");
  await expect(hilo(page).getByText("Hola, ya lo miro")).toBeVisible();
  await expect(hilo(page).getByText("Vos", { exact: true })).toBeVisible();
  await expect(mensaje(page)).toHaveValue("");
  await expect(hilo(page).getByText(/^Falló/)).toBeVisible({ timeout: 60_000 });
  await expect(hilo(page).getByRole("button", { name: "Reintentar" })).toBeVisible();

  const otra = await abrir(await entrarComo(browser, datos.admin), conversacion(0, "todas"));
  await expect(hilo(otra).getByText(datos.agente.nombre, { exact: true })).toBeVisible();
});

test("un INSERT de entrante con la pantalla abierta aparece en menos de 2 s tras publicarlo por la API", async ({ browser }) => {
  const contexto = await entrarComo(browser, datos.agente);
  const page = await contexto.newPage();
  const enVivo = page.waitForResponse((r) => r.url().includes("/bandeja/api/eventos") && r.ok(), { timeout: 90_000 });
  await page.goto(conversacion(0), { timeout: 90_000 });
  await expect(hilo(page)).toContainText(`Consulta de ${UNO}`);
  await enVivo;
  sembrarEntrante(E.id, datos.ids[0], "Gracias, espero");
  // Una nota publica un evento de la conversación: con él la pantalla vuelve a leer el hilo.
  const r = await fetch(`${API}/bandeja/conversaciones/${datos.ids[0]}/notas`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cookieDe(datos.admin).value}`, "Content-Type": "application/json" },
    body: JSON.stringify({ texto: "Lo sigo de cerca", menciones: [] }),
  });
  expect(r.ok, `la nota por la API: ${r.status}`).toBe(true);
  await expect(hilo(page).getByText("Gracias, espero")).toBeVisible({ timeout: 2_000 });
});

test("nota con mención avisa al otro usuario", async ({ browser }) => {
  const agente = await abrir(await entrarComo(browser, datos.agente), "/bandeja");
  await expect(fila(agente, UNO)).toBeVisible();
  await expect(fila(agente, UNO).getByLabel(/menciones sin leer/)).toHaveCount(0);

  const admin = await abrir(await entrarComo(browser, datos.admin), conversacion(0, "todas"));
  await admin.getByRole("button", { name: "Nota interna" }).click();
  const nota = admin.getByRole("textbox", { name: "Nota interna" });
  await nota.pressSequentially("Mirá esto @Persona");
  await admin.getByRole("option", { name: datos.agente.nombre }).click();
  await admin.getByRole("button", { name: "Guardar nota" }).click();
  await expect(hilo(admin).getByText(`@${datos.agente.nombre}`)).toBeVisible();

  await expect(fila(agente, UNO).getByLabel("1 menciones sin leer")).toBeVisible();
});

test("posponer y resolver sacan la fila de Mías", async ({ browser }) => {
  const page = await abrir(await entrarComo(browser, datos.agente), conversacion(1, "sin_asignar"));
  await acciones(page).getByRole("button", { name: "Tomar" }).click();
  await expect(acciones(page).getByRole("button", { name: "Tomar" })).toHaveCount(0);
  await page.goto(conversacion(1));
  await expect(fila(page, DOS)).toBeVisible();
  await expect(fila(page, UNO)).toBeVisible();

  await acciones(page).getByRole("button", { name: "Posponer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^En 1 hora/ }).click();
  await expect(fila(page, DOS)).toHaveCount(0);

  await fila(page, UNO).click();
  await expect(hilo(page)).toContainText(`Consulta de ${UNO}`);
  await acciones(page).getByRole("button", { name: "Resolver" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Resolver" }).click();
  await expect(fila(page, UNO)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Pestañas" }).getByRole("button", { name: /^Cerradas/ }).click();
  await expect(fila(page, UNO)).toBeVisible();
});

test("fuera de ventana no hay texto libre", async ({ browser }) => {
  const page = await abrir(await entrarComo(browser, datos.agente), conversacion(3, "sin_asignar"));
  await expect(page.getByText("Ventana cerrada").first()).toBeVisible();
  await expect(mensaje(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Nota interna" }).click();
  await expect(page.getByRole("textbox", { name: "Nota interna" })).toBeVisible();
});

test("con 390x844 hay una columna, Atrás vuelve a la lista y document.documentElement.scrollWidth <= 390", async ({ browser }) => {
  const contexto = await entrarComo(browser, datos.agente, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await abrir(contexto, "/bandeja?p=sin_asignar");
  const ancho = () => page.evaluate(() => document.documentElement.scrollWidth);
  await expect(fila(page, TRES)).toBeVisible();
  expect(await ancho()).toBeLessThanOrEqual(390);

  await fila(page, TRES).click();
  await expect(hilo(page)).toContainText(`Consulta de ${TRES}`);
  await expect(lista(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Volver a la lista" })).toBeVisible();
  expect(await ancho()).toBeLessThanOrEqual(390);

  await page.goBack();
  await expect(fila(page, TRES)).toBeVisible();
  await expect(hilo(page)).toHaveCount(0);
});

test("si en otra pestaña entra otra persona o se sale, ésta se limpia y vuelve a entrar", async ({ browser }) => {
  const contexto = await entrarComo(browser, datos.agente);
  const page = await abrir(contexto, conversacion(2, "sin_asignar"));
  await expect(hilo(page)).toContainText(`Consulta de ${TRES}`);
  await mensaje(page).fill("Borrador de la persona dos");

  const otra = await contexto.newPage();
  await contexto.addCookies([cookieDe(datos.admin)]);
  await otra.goto("/bandeja", { timeout: 90_000 });
  // Vuelve a entrar en la bandeja, ahora de la otra persona: sin la conversación ni lo escrito.
  await expect(page).toHaveURL(/\/bandeja$/);
  await expect(lista(page)).toBeVisible();
  await expect(hilo(page)).toHaveCount(0);
  await expect(otra).toHaveURL(/\/bandeja/);
  await page.goto(conversacion(2, "sin_asignar"));
  await expect(mensaje(page)).toHaveValue("");

  await otra.getByRole("button", { name: "Salir" }).click();
  await expect(otra).toHaveURL(/\/entrar$/);
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByText(`Consulta de ${TRES}`)).toHaveCount(0);
});

test("sin cookie /bandeja redirige a /entrar", async ({ browser }) => {
  const page = await abrir(await entrarComo(browser, null), "/bandeja");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("el token no aparece en el HTML ni en las respuestas", async ({ browser }) => {
  const contexto = await entrarComo(browser, datos.agente);
  const token = (await contexto.cookies())[0].value;
  const page = await contexto.newPage();
  const cuerpos: Promise<string>[] = [];
  page.on("response", (r) => {
    // Los eventos no terminan nunca; esa respuesta la arma la API, que no conoce la cookie.
    if (!r.url().includes("/bandeja/api/eventos")) cuerpos.push(r.text().catch(() => ""));
  });
  await page.goto(conversacion(2, "sin_asignar"), { timeout: 90_000 });
  await expect(hilo(page)).toContainText(`Consulta de ${TRES}`);
  const textos = [...(await Promise.all(cuerpos)), await page.content()];
  // Que el buscador haya mirado lo que tenía que mirar.
  expect(textos.some((t) => t.includes(`Consulta de ${TRES}`))).toBe(true);
  expect(textos.filter((t) => t.includes(token)).length, "respuestas con el token").toBe(0);
  expect(await page.evaluate(() => document.cookie.length), "cookies a la vista de la página").toBe(0);
});

test("resolver abre la siguiente, y «Deshacer» trae de vuelta la resuelta", async ({ browser }) => {
  // Empresa propia: no depende de cómo dejaron las conversaciones los tests de arriba.
  const e = nuevaEmpresa(`E2E Resolver ${SUFIJO}`, `e2e-resolver-${SUFIJO}`);
  const [primera, segunda] = ["Cliente primero", "Cliente segundo"];
  const d = sembrarBandeja(creadas, emails, e, [
    { nombre: primera, hace: "3 hours" },
    { nombre: segunda, hace: "2 hours" },
  ]);
  const contexto = await entrarComo(browser, null);
  await contexto.addCookies([cookieDeSesion({ ...d.agente, tenantId: e.id })]);
  const page = await abrir(contexto, "/bandeja?p=sin_asignar");
  for (const [i, nombre] of [primera, segunda].entries()) {
    await page.goto(`/bandeja?p=sin_asignar&c=${d.ids[i]}`);
    await expect(hilo(page)).toContainText(`Consulta de ${nombre}`);
    await acciones(page).getByRole("button", { name: "Tomar" }).click();
    await expect(acciones(page).getByRole("button", { name: "Tomar" })).toHaveCount(0);
  }
  await page.goto(`/bandeja?p=mias&c=${d.ids[0]}`);
  await expect(hilo(page)).toContainText(`Consulta de ${primera}`);
  await expect(fila(page, segunda)).toBeVisible();

  await acciones(page).getByRole("button", { name: "Resolver" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Resolver" }).click();
  await expect(page).toHaveURL(new RegExp(`c=${d.ids[1]}`));
  await expect(hilo(page)).toContainText(`Consulta de ${segunda}`);
  await expect(fila(page, primera)).toHaveCount(0);
  await expect(page.getByText(`Resolviste la conversación de ${primera}`)).toBeVisible();

  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page).toHaveURL(new RegExp(`c=${d.ids[0]}`));
  await expect(hilo(page)).toContainText(`Consulta de ${primera}`);
  await expect(fila(page, primera)).toBeVisible();
  await expect(acciones(page).getByRole("button", { name: "Resolver" })).toBeVisible();
});

test("sólo el operador habilita la bandeja: el ADMIN ve que no puede, y después de habilitarla atiende en Conecta", async ({ browser }) => {
  const e = nuevaEmpresa(`E2E Habilitar ${SUFIJO}`, `e2e-habilitar-${SUFIJO}`);
  const email = `${e.slug}-admin@example.com`;
  sembrarEmpresa(creadas, e, 0, 0);
  sembrarPersona(emails, email, e.id, "ADMIN");
  const sesion = cookieDeSesion({ usuarioId: psql(`SELECT id FROM usuarios WHERE email = '${email}';`).trim(), email, tenantId: e.id });
  const contexto = await entrarComo(browser, null);
  await contexto.addCookies([sesion]);

  const admin = await abrir(contexto, "/ajustes-bandeja");
  await expect(admin.getByRole("main").getByText("la habilita Novasis", { exact: false })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Atender desde Novasis Conecta" })).toHaveCount(0);
  // La pantalla no lo ofrece, y la API tampoco lo deja.
  const r = await fetch(`${API}/bandeja/ajustes`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${sesion.value}`, "Content-Type": "application/json" },
    body: JSON.stringify({ modo: "CONECTA" }),
  });
  expect(r.status).toBe(403);
  expect(await r.text()).toContain("CONECTA_LO_HABILITA_NOVASIS");

  const operador = await abrir(await entrarComo(browser, null, { storageState: "e2e/.auth/operador.json" }), `/empresas/${e.id}/bandeja`);
  await operador.getByRole("button", { name: "Pasar a la bandeja de Conecta" }).click();
  const dialogo = operador.getByRole("dialog");
  await dialogo.getByRole("textbox").fill("CONECTA");
  await dialogo.getByRole("button", { name: "Pasar a Conecta" }).click();
  await expect(operador.getByRole("status")).toContainText("ya atiende en la bandeja de Conecta");

  await admin.reload();
  await expect(admin.getByRole("button", { name: "Volver a atender en Chatwoot" })).toBeVisible();
});

/**
 * «Deshacer» contra la base real: tiene que quedar como estaba, no «abierta y a nombre de quien deshace». Cada caso con su empresa;
 * el estado previo se escribe en la base y el cierre y el deshacer salen de la pantalla.
 */
function sembrarParaDeshacer(clave: string) {
  const e = nuevaEmpresa(`E2E Deshacer ${clave} ${SUFIJO}`, `e2e-deshacer-${clave}-${SUFIJO}`);
  const d = sembrarBandeja(creadas, emails, e, [{ nombre: `Cliente ${clave}`, hace: "2 hours" }]);
  return { e, id: d.ids[0], agente: d.agente, admin: d.admin, nombre: `Cliente ${clave}` };
}
const enBase = (id: string) =>
  psql(`SELECT estado || '|' || coalesce(asignado_a::text, '-') || '|' || coalesce(extract(epoch FROM pospuesta_hasta)::text, '-') FROM conversaciones WHERE id = '${id}';`).trim();
async function resolverYDeshacer(page: Page, id: string, nombre: string) {
  await expect(hilo(page)).toContainText(`Consulta de ${nombre}`);
  await acciones(page).getByRole("button", { name: "Resolver" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Resolver" }).click();
  await expect(page.getByText(`Resolviste la conversación de ${nombre}`)).toBeVisible();
  expect(enBase(id).split("|")[0]).toBe("CERRADA");
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page).toHaveURL(new RegExp(`c=${id}`));
  await expect(acciones(page).getByRole("button", { name: "Resolver" })).toBeVisible();
}
async function entrarEn(browser: Browser, p: PersonaSembrada, tenantId: string, ruta: string) {
  const contexto = await entrarComo(browser, null);
  await contexto.addCookies([cookieDeSesion({ ...p, tenantId })]);
  return abrir(contexto, ruta);
}

test("«Deshacer» devuelve una pospuesta con su misma fecha", async ({ browser }) => {
  const s = sembrarParaDeshacer("pospuesta");
  psql(`UPDATE conversaciones SET asignado_a = '${s.agente.usuarioId}', asignado_en = now(), asignacion_manual = true, pospuesta_hasta = date_trunc('milliseconds', now() + interval '1 day') WHERE id = '${s.id}';`);
  const antes = enBase(s.id);
  expect(antes.endsWith("|-")).toBe(false);
  const page = await entrarEn(browser, s.agente, s.e.id, `/bandeja?p=pospuestas&c=${s.id}`);
  await expect(fila(page, s.nombre)).toBeVisible();

  await resolverYDeshacer(page, s.id, s.nombre);
  expect(enBase(s.id)).toBe(antes);
  await page.goto("/bandeja?p=pospuestas");
  await expect(fila(page, s.nombre)).toBeVisible();
  await page.goto("/bandeja?p=mias");
  await expect(lista(page)).toBeVisible();
  await expect(fila(page, s.nombre)).toHaveCount(0);
});

test("«Deshacer» la de otra persona se la devuelve a ella, no a quien deshace", async ({ browser }) => {
  const s = sembrarParaDeshacer("ajena");
  psql(`UPDATE conversaciones SET asignado_a = '${s.agente.usuarioId}', asignado_en = now(), asignacion_manual = true WHERE id = '${s.id}';`);
  const antes = enBase(s.id);
  const page = await entrarEn(browser, s.admin, s.e.id, `/bandeja?p=todas&c=${s.id}`);

  await resolverYDeshacer(page, s.id, s.nombre);
  expect(enBase(s.id)).toBe(antes);
  await expect(page.getByText(`La atiende ${s.agente.nombre} ·`, { exact: false })).toBeVisible();
  await page.goto("/bandeja?p=mias");
  await expect(lista(page)).toBeVisible();
  await expect(fila(page, s.nombre)).toHaveCount(0);
});

test("«Deshacer» una que tenía el bot se la devuelve al bot", async ({ browser }) => {
  const s = sembrarParaDeshacer("bot");
  // Con la respuesta ya enviada no queda un turno por preparar.
  psql(`INSERT INTO bot_config (tenant_id, activo) VALUES ('${s.e.id}', true);
        UPDATE conversaciones SET estado = 'BOT', bot_desde = now() - interval '3 hours' WHERE id = '${s.id}';
        INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha) VALUES ('${s.e.id}', '${s.id}', 'SALIENTE', 'TEXTO', 'Respuesta del bot', 'ENVIADO', now() - interval '1 hour');`);
  const antes = enBase(s.id);
  expect(antes).toBe("BOT|-|-");
  const page = await entrarEn(browser, s.admin, s.e.id, `/bandeja?p=bot&c=${s.id}`);

  await resolverYDeshacer(page, s.id, s.nombre);
  expect(enBase(s.id)).toBe(antes);
  await expect(page.getByText("La atiende el bot ·", { exact: false })).toBeVisible();
  await page.goto("/bandeja?p=bot");
  await expect(fila(page, s.nombre)).toBeVisible();
});
