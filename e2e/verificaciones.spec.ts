import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { lookup } from "node:dns/promises";
import { expect, request, test } from "@playwright/test";
import { elegir } from "./elegir.ts";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { crearWebhookReal, idsDeEmpresasPorSlug, limpiar, limpiarPersonas, nuevaEmpresa, psql, restringirDestinos, sembrarEmpresa, sembrarEntrega, sembrarWebhook } from "./semilla.ts";
import { alertasDeHoy } from "./alertas-hoy.ts";

/**
 * QUÉ PRUEBA Y QUÉ NO el test de §11.3 (no ampliar el título sin ampliar la prueba):
 *   PRUEBA: una entrega RENDIDA, producida por el procesador real de la cola (no escrita a mano en ese estado), aparece en "Hoy" como
 *     alerta con su botón, sin que nadie la busque; y antes de que exista, la alerta no está.
 *   NO PRUEBA: (a) el evento que dispara una entrega (un mensaje entrante firmado por Meta -> fila de entrega): la entrega se SIEMBRA por SQL
 *     como CANCELADA y se reintenta por la API; (b) un destino CAÍDO de verdad: acá el destino queda "no permitido", que el procesador rinde
 *     EN EL ACTO (`entrega.processor.ts`, rama "destino no permitido"), sin POST ni backoff; un 5xx o un timeout pasan por PENDIENTE y
 *     reintentos con espera hasta agotarlos, y ese camino —el que sufre un cliente real— no se ejercita acá; (c) que la alerta dura 24 h
 *     (una entrega rendida deja de contar al día: Task 13).
 * QUÉ NO BARRE el test de §11.4: las respuestas de las Server Actions (alta de empresa, de persona, de canal, techo, reintentos, salir),
 *   ni la pantalla "Elegí una empresa" (lleva el `token_seleccion` de 5 minutos, por diseño). Tampoco las dos excepciones diseñadas: la
 *   contraseña inicial del alta de persona (se muestra una vez) y el verify token (se pide con un botón); esas las cubren
 *   `empresas.spec.ts` y `canales.spec.ts`.
 *
 * Las verificaciones de §11 del diseño que NO tenían ya un spec propio, contra la consola y la API corriendo (Task 12, Step 6).
 *
 *   1. alta de empresa, persona y canal POR LA PANTALLA, sin tocar la base ni el seed      -> test 1
 *   2. una persona con dos membresías elige; con una sola entra directo                    -> `e2e/entrar.spec.ts` (2 tests)
 *   3. una entrega RENDIDA producida por el procesador real aparece como alerta en "Hoy"  -> test 2 (ver abajo QUÉ prueba y QUÉ NO)
 *   4. ninguna pantalla CON SESIÓN estática contiene un secreto                            -> test 3 (ver abajo lo que NO barre)
 *   5. una persona sin rol de operador recibe 404, no 403                                  -> test 4 (la pantalla: `e2e/entrar.spec.ts`)
 *   6. cada acceso cruzado deja fila de auditoría, incluidos los denegados                 -> test 5
 *
 * **SERIAL e interdependiente** (los tests 4 y 5 comparten la persona y la empresa de siembra): se corre el ARCHIVO entero.
 * Gasta UN login de `POST /auth/login` (el de la persona sin operador, test 4): la suite pasa de 6 a 7 por corrida.
 * La limpieza se acota a lo que el spec crea (ids y emails en arrays, igualdad, nunca patrones).
 *
 * Reglas de secretos: las del alta de persona y de canal son las de `empresas.spec.ts` / `canales.spec.ts`: sin matchers de
 * locator mientras el secreto está en pantalla, y la página va a `about:blank` en un `finally`.
 */

const API = process.env.API_URL ?? "http://localhost:3100/api/v1";
const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const slugs: string[] = [];
const emails: string[] = [];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const S = nuevaEmpresa(`E2E Verif S ${SUFIJO}`, `e2e-verif-s-${SUFIJO}`); // la de siembra: webhook roto, centinelas
const W = nuevaEmpresa(`E2E Verif W ${SUFIJO}`, `e2e-verif-w-${SUFIJO}`); // la del webhook que se rompe a propósito
const escalar = (sql: string) => psql(sql).trim();

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  try {
    await lookup("example.com");
  } catch {
    throw new Error("SIN RED: este spec necesita resolver example.com (la API valida los destinos de webhook con DNS real). No es un fallo del producto.");
  }
});
test.afterAll(() => {
  limpiarPersonas(emails);
  limpiar([...creadas, ...idsDeEmpresasPorSlug(slugs)]);
});

function tokenDelOperador(): string {
  const estado = JSON.parse(readFileSync("e2e/.auth/operador.json", "utf8")) as { cookies: { name: string; value: string }[] };
  const cookie = estado.cookies.find((c) => c.name === NOMBRE_COOKIE_SESION);
  if (!cookie) throw new Error("e2e/.auth/operador.json no tiene la cookie de sesión: ¿corrió el global-setup?");
  return cookie.value;
}
const apiConToken = (token?: string) => request.newContext({ baseURL: `${API}/`, extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {} });

// ---------------------------------------------------------------------------------------------------------------------
test("§11.1 — alta de empresa, de persona y de canal por la pantalla, sin tocar la base ni el seed", async ({ page }) => {
  const slug = `e2e-verif-alta-${SUFIJO}`;
  const nombre = `E2E Verif Alta ${SUFIJO}`;
  const email = `e2e-verif-alta-${SUFIJO}@example.com`;
  const identificador = `e2e-verif-wa-${SUFIJO}`;
  slugs.push(slug);
  emails.push(email);
  expect(escalar(`SELECT count(*) FROM tenants WHERE slug = '${slug}';`), "antes: la empresa no existe").toBe("0");

  // Empresa.
  await page.goto("/empresas/nueva");
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Slug").fill(slug);
  await page.getByLabel("RUC (opcional)").fill("80123456-7");
  await page.getByRole("button", { name: "Dar de alta la empresa" }).click();
  await expect(page).toHaveURL(/\/empresas\/[0-9a-f-]{36}\/personas\?nueva=1$/);
  const tenantId = escalar(`SELECT id FROM tenants WHERE slug = '${slug}';`);
  expect(tenantId).toMatch(UUID);

  // Persona (VENTANA PELIGROSA: la contraseña generada está en pantalla; sin matchers de locator).
  try {
    await page.getByLabel("Email").fill(email);
    await elegir(page, "Rol", "ADMIN");
    await page.getByRole("button", { name: "Dar de alta a la persona" }).click();
    await page.getByLabel("Contraseña inicial").waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: "Ya la guardé" }).click();
    await page.getByText("ya se mostró y no se puede volver a ver").locator("visible=true").waitFor({ timeout: 5_000 });
  } finally {
    await page.goto("about:blank");
  }
  expect(escalar(`SELECT count(*) FROM usuarios u JOIN membresias m ON m.usuario_id = u.id WHERE u.email = '${email}' AND m.tenant_id = '${tenantId}' AND m.rol = 'ADMIN';`), "la persona quedó con su membresía ADMIN en la empresa").toBe("1");

  // Canal (VENTANA PELIGROSA: credenciales tipeadas).
  const access = `EAAG-${randomUUID()}`;
  await page.goto(`/empresas/${tenantId}/canales/nuevo`);
  try {
    // WhatsApp/META_CLOUD tiene su alta guiada (necesita a Meta): el canal de esta prueba es WhatsApp por Evolution.
    await elegir(page, "Proveedor", "WhatsApp (Evolution Cloud)");
    await page.getByRole("textbox", { name: "Identificador", exact: true }).fill(identificador);
    await page.getByLabel("URL base").locator("visible=true").fill("https://evolution.invalid");
    await page.getByLabel("API key").locator("visible=true").fill(access);
    await page.getByLabel("Instancia").locator("visible=true").fill("inst-e2e");
    await page.getByRole("button", { name: "Dar de alta el canal" }).locator("visible=true").click();
    await page.waitForURL(new RegExp(`/empresas/${tenantId}/canales\\?alta=1$`), { timeout: 15_000 });
    await page.getByRole("status").filter({ hasText: "Canal dado de alta" }).waitFor({ timeout: 10_000 });
  } finally {
    await page.goto("about:blank");
  }
  expect(escalar(`SELECT count(*) FROM canales WHERE tenant_id = '${tenantId}' AND identificador = '${identificador}' AND proveedor = 'EVOLUTION_CLOUD';`), "el canal quedó en la empresa").toBe("1");
  expect(escalar(`SELECT count(*) FROM canales WHERE credenciales_cifradas LIKE '%${access}%';`), "las credenciales están cifradas en la base").toBe("0");

  // Y la consola lo muestra, como lo vería una persona: la empresa en "Hoy" con su canal.
  await page.goto(`/hoy?q=${encodeURIComponent(nombre)}`);
  await expect(page.getByRole("table")).toBeVisible();
  const fila = page.getByRole("row").filter({ hasText: nombre });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText("WA");
  // Lo único que el spec escribió en la base es la limpieza (afterAll, por id): todo lo de arriba lo creó la API desde la consola.
});

// ---------------------------------------------------------------------------------------------------------------------
test("§11.3 — una entrega rendida por el procesador real (destino no permitido) aparece como alerta en 'Hoy' sin que nadie la busque", async ({ page }) => {
  sembrarEmpresa(creadas, W, 0, 0);
  const real = await crearWebhookReal(W.id, `https://example.com/verif-${SUFIJO}`);
  const entrega = sembrarEntrega(W.id, real, { estado: "CANCELADA", intentos: 0, haceMs: 5000 });

  const alertaDeW = () => alertasDeHoy(page).filter({ hasText: W.nombre }).filter({ hasText: "no están llegando" });
  const abrirHoy = async () => {
    await page.goto(`/hoy?q=${encodeURIComponent(W.nombre)}`);
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: W.nombre }), "la empresa está en la tabla: la pantalla de verdad").toHaveCount(1);
  };

  // Antes de romperlo: sin alerta de entregas para W.
  await abrirHoy();
  await expect(alertaDeW()).toHaveCount(0);

  // Se "rompe" el destino: deja de estar permitido y el reintento lo procesa la cola. Es el camino que rinde EN EL ACTO; un 5xx o un timeout (backoff) NO se ejercita.
  restringirDestinos(W.id, "destino-permitido.example.org");
  const api = await apiConToken(tokenDelOperador());
  try {
    const r = await api.post(`operador/empresas/${W.id}/entregas/${entrega}/reintentar`);
    expect(r.status(), "el reintento se encoló").toBeLessThan(300);
  } finally {
    await api.dispose();
  }
  await expect.poll(() => escalar(`SELECT estado FROM webhook_entregas WHERE id = '${entrega}';`), { timeout: 30_000 }).toBe("RENDIDA");

  // Nadie fue a buscarlo: abre "Hoy" y el problema está arriba, con su botón.
  await abrirHoy();
  await expect(alertaDeW()).toHaveCount(1);
  await expect(alertaDeW()).toContainText("1 entrega sin resolver, 1 se rindió hoy");
  const boton = alertaDeW().getByRole("link", { name: "Ver webhooks" });
  await expect(boton).toHaveAttribute("href", `/empresas/${W.id}/webhooks`);
  await boton.click();
  await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible();
  // La pantalla de la baja muestra ESE endpoint con su entrega rendida contada (no la lista de entregas: la acción de esta alerta es dar de baja el endpoint).
  const ficha = page.locator(`[data-webhook="${real}"]`).locator("visible=true");
  await expect(ficha).toHaveCount(1);
  await expect(ficha.locator("dt", { hasText: "Rendidas" }).locator("xpath=following-sibling::dd[1]")).toHaveText("1");
});

// ---------------------------------------------------------------------------------------------------------------------
const CENTINELAS = {
  credenciales: `CENTINELA-CRED-${randomUUID()}`,
  verifyToken: `CENTINELA-VT-${randomUUID()}`,
  secretoWebhook: `CENTINELA-WH-${randomUUID()}`,
  payload: `CENTINELA-PAYLOAD-${randomUUID()}`,
  hash: `CENTINELA-HASH-${randomUUID()}`,
};
const emailS = `e2e-verif-s-${SUFIJO}@example.com`;

test("§11.4 — ninguna pantalla estática con sesión contiene un secreto: HTML servido, flight de RSC y DOM hidratado", async ({ page, context }) => {
  sembrarEmpresa(creadas, S, 50, 10);
  const webhook = sembrarWebhook(S.id);
  sembrarEntrega(S.id, webhook, { estado: "RENDIDA", intentos: 5, haceMs: 5000, payload: CENTINELAS.payload, ultimoError: "sembrado", ultimoStatus: 500 });
  emails.push(emailS);
  psql(`
    BEGIN;
    UPDATE canales SET credenciales_cifradas = '${CENTINELAS.credenciales}', webhook_verify_token = '${CENTINELAS.verifyToken}' WHERE tenant_id = '${S.id}';
    UPDATE webhooks_salientes SET secreto_cifrado = '${CENTINELAS.secretoWebhook}' WHERE id = '${webhook}';
    INSERT INTO usuarios (email, password_hash) VALUES ('${emailS}', '${CENTINELAS.hash}');
    INSERT INTO membresias (usuario_id, tenant_id, rol) SELECT id, '${S.id}', 'ADMIN'::usuario_rol FROM usuarios WHERE email = '${emailS}';
    COMMIT;`);

  const cookie = (await context.cookies()).find((c) => c.name === NOMBRE_COOKIE_SESION)!;
  const prohibidos: [string, string][] = [
    ...Object.entries(CENTINELAS),
    ["el JWT de la sesión", cookie.value],
    ["la contraseña del operador", process.env.E2E_OPERADOR_PASSWORD ?? "\u0000sin-password"],
  ];
  const patrones: [string, RegExp][] = [
    ["un JWT", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
    ["un nombre de columna secreta", /password_hash|smtp_pass|secreto_cifrado|credenciales_cifradas|webhook_verify_token|key_hash/],
    ["una api key", /convk_[0-9a-f]{20,}/],
  ];
  const revisar = (donde: string, texto: string) => {
    for (const [nombre, valor] of prohibidos) expect(texto.includes(valor), `${donde}: ${nombre}`).toBe(false);
    for (const [nombre, re] of patrones) expect(re.test(texto), `${donde}: ${nombre}`).toBe(false);
  };

  // Cada pantalla con una marca que SÓLO está en ella (el riel y el título del grupo los trae hasta un 404).
  const pantallas: { ruta: string; marca: string }[] = [
    { ruta: `/hoy?q=${encodeURIComponent(S.nombre)}`, marca: S.nombre },
    { ruta: `/empresas?q=${encodeURIComponent(S.nombre)}`, marca: S.nombre },
    { ruta: "/empresas/nueva", marca: "Dar de alta la empresa" },
    { ruta: `/empresas/${S.id}`, marca: "Dar de alta una persona" },
    { ruta: "/operadores", marca: "Agregar operador" },
    { ruta: `/empresas/${S.id}/personas`, marca: "Dar de alta a la persona" },
    { ruta: `/empresas/${S.id}/canales`, marca: `sembrado-${S.id.slice(0, 8)}` },
    { ruta: `/empresas/${S.id}/canales/nuevo`, marca: 'name="phone_number_id"' },
    { ruta: `/empresas/${S.id}/canales/redes`, marca: 'name="pagina_id"' },
    { ruta: `/empresas/${S.id}/entregas?estado=todas`, marca: `data-entrega=` },
    { ruta: `/consumo?q=${encodeURIComponent(S.nombre)}`, marca: S.nombre },
    { ruta: `/consumo?empresa=${S.id}`, marca: "Guardar techo" },
    { ruta: "/cuenta", marca: process.env.E2E_OPERADOR_EMAIL ?? "Tu cuenta" },
    { ruta: `/empresas/${randomUUID()}/canales`, marca: "No encontramos eso" },
  ];
  for (const { ruta, marca } of pantallas) {
    const servido = await (await page.request.get(ruta)).text();
    expect(servido.includes(marca), `${ruta}: es la pantalla de verdad (marca presente)`).toBe(true);
    revisar(`${ruta} (HTML servido)`, servido);

    const flight = await page.request.get(ruta, { headers: { RSC: "1" } });
    const cuerpoFlight = await flight.text();
    expect(flight.headers()["content-type"] ?? "", `${ruta}: es flight`).toContain("text/x-component");
    expect(cuerpoFlight.length, `${ruta}: flight no vacío`).toBeGreaterThan(100);
    revisar(`${ruta} (flight RSC)`, cuerpoFlight);

    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 }).locator("visible=true")).toHaveCount(1);
    revisar(`${ruta} (DOM hidratado)`, await page.content());
  }

  // Las pantallas sin sesión (la entrada) y la explicación: contexto sin cookies.
  const anonimo = await request.newContext({ baseURL: process.env.CONSOLA_URL ?? "http://localhost:3000" });
  try {
    const entrar = await (await anonimo.get("/entrar")).text();
    expect(entrar.includes("Entrar"), "/entrar: es la pantalla de verdad").toBe(true);
    revisar("/entrar (HTML servido)", entrar);
  } finally {
    await anonimo.dispose();
  }
  const sinAcceso = await (await page.request.get("/sin-acceso")).text();
  expect(sinAcceso.includes("no tiene acceso al panel de tu empresa"), "/sin-acceso: es la pantalla de verdad").toBe(true);
  revisar("/sin-acceso (HTML servido)", sinAcceso);

  // La marca del barrido no es vacía: los centinelas SÍ están en la base, así que la prueba mide algo.
  expect(escalar(`SELECT count(*) FROM canales WHERE credenciales_cifradas = '${CENTINELAS.credenciales}';`)).toBe("1");
});

// ---------------------------------------------------------------------------------------------------------------------
const emailSinOperador = `e2e-verif-sin-${SUFIJO}@example.com`;
const passwordSinOperador = randomUUID().replace(/-/g, "");
let usuarioSinOperador = "";
let tokenSinOperador = "";
/** Las rutas cruzadas que la persona sin operador prueba contra la empresa S, y lo que se espera de cada una. */
const cruces = (id: string) => [
  { metodo: "GET", ruta: "operador/tablero" },
  { metodo: "GET", ruta: "operador/empresas" },
  { metodo: "GET", ruta: `operador/empresas/${id}/canales` },
  { metodo: "GET", ruta: `operador/empresas/${id}/consumo?desde=2026-01-01T00:00:00Z&hasta=2026-12-31T00:00:00Z` },
  { metodo: "PATCH", ruta: `operador/empresas/${id}/techo`, data: { techo_mensual: 1 } },
  { metodo: "GET", ruta: `operador/empresas/${id}/entregas` },
  { metodo: "POST", ruta: `operador/empresas/${id}/personas`, data: { email: `x-${SUFIJO}@example.com`, rol: "AGENTE" } },
];

test("§11.5 — una persona sin rol de operador recibe 404, no 403, y con el mismo cuerpo que una ruta que no existe", async () => {
  const operador = await apiConToken(tokenDelOperador());
  try {
    const alta = await operador.post(`operador/empresas/${S.id}/personas`, { data: { email: emailSinOperador, password: passwordSinOperador, rol: "ADMIN" } });
    expect(alta.status(), "alta de la persona de prueba").toBe(201);
    usuarioSinOperador = ((await alta.json()) as { usuario_id: string }).usuario_id;
    expect(usuarioSinOperador).toMatch(UUID);
    emails.push(emailSinOperador);
  } finally {
    await operador.dispose();
  }

  // El único login de este spec.
  const anonimo = await apiConToken();
  try {
    const login = await anonimo.post("auth/login", { data: { email: emailSinOperador, password: passwordSinOperador } });
    expect(login.status(), "login de la persona sin operador (¿throttle? 10 por minuto)").toBe(200);
    const { token_seleccion } = (await login.json()) as { token_seleccion: string };
    const empresa = await anonimo.post("auth/empresa", { data: { tenant_id: S.id }, headers: { Authorization: `Bearer ${token_seleccion}` } });
    expect(empresa.status()).toBe(200);
    tokenSinOperador = ((await empresa.json()) as { access_token: string }).access_token;
  } finally {
    await anonimo.dispose();
  }

  // Control positivo del PATCH: el operador puede fijar el techo (al valor que ya tiene, sin cambiar nada). Sin esto, un 404 por un verbo o
  // un cuerpo mal armados pasaría por "denegado".
  const operadorPatch = await apiConToken(tokenDelOperador());
  try {
    const r = await operadorPatch.patch(`operador/empresas/${S.id}/techo`, { data: { techo_mensual: 50 } });
    expect(r.status(), "control: PATCH techo con el operador").toBe(200);
  } finally {
    await operadorPatch.dispose();
  }
  // Control positivo: las mismas rutas GET con la sesión del OPERADOR dan 200. Sin esto, un 404 por una ruta mal escrita
  // pasaría por "denegado" (la aserción de abajo no distingue una ruta que no existe de un permiso que falta).
  const operadorDeNuevo = await apiConToken(tokenDelOperador());
  try {
    for (const { metodo, ruta } of cruces(S.id).filter((c) => c.metodo === "GET")) {
      expect((await operadorDeNuevo.fetch(ruta, { method: metodo })).status(), `control: ${metodo} ${ruta} con el operador`).toBe(200);
    }
  } finally {
    await operadorDeNuevo.dispose();
  }

  const persona = await apiConToken(tokenSinOperador);
  const sinToken = await apiConToken();
  try {
    for (const { metodo, ruta, data } of cruces(S.id)) {
      const r = await persona.fetch(ruta, { method: metodo, data });
      expect(r.status(), `${metodo} ${ruta}: con sesión válida pero sin es_operador`).toBe(404);
      expect(r.status()).not.toBe(403);
      // Idéntico a lo que da una ruta que nunca existió: ni siquiera el cuerpo la delata.
      const cuerpo = (await r.json()) as { statusCode: number; message: string; error: string };
      const inexistente = await persona.fetch(`operador/ruta-que-no-existe-${randomUUID()}`, { method: metodo, data });
      const cuerpoInexistente = (await inexistente.json()) as typeof cuerpo;
      expect(Object.keys(cuerpo).sort(), `${metodo} ${ruta}: misma forma de cuerpo`).toEqual(Object.keys(cuerpoInexistente).sort());
      expect(cuerpo.message, `${metodo} ${ruta}: mismo estilo de mensaje`).toBe(`Cannot ${metodo} /api/v1/${ruta}`);

      const anon = await sinToken.fetch(ruta, { method: metodo, data });
      expect(anon.status(), `${metodo} ${ruta}: sin token`).toBe(404);
    }
  } finally {
    await persona.dispose();
    await sinToken.dispose();
  }
  expect(escalar(`SELECT techo_mensual FROM tenants WHERE id = '${S.id}';`), "el PATCH denegado no cambió el techo").toBe("50");
  expect(escalar(`SELECT count(*) FROM usuarios WHERE email = 'x-${SUFIJO}@example.com';`), "el alta denegada no creó a nadie").toBe("0");
});

// ---------------------------------------------------------------------------------------------------------------------
// Task 13: la auditoría guarda la RUTA sin query string (el query no agrega nada y es texto del cliente en una tabla de evidencia).
const sinConsulta = (ruta: string) => ruta.split("?")[0];

test("§11.6 — cada acceso cruzado deja fila de auditoría, los denegados incluidos", async () => {
  const filas = (sql: string) => Number(escalar(sql));
  const total = cruces(S.id).length;

  // Los denegados del test anterior: una fila por request, con su método, su ruta (que nombra a la empresa) y su status 404.
  expect(filas(`SELECT count(*) FROM operador_audit WHERE usuario_id = '${usuarioSinOperador}';`), "una fila por cada request denegado de la persona").toBe(total);
  expect(filas(`SELECT count(*) FROM operador_audit WHERE usuario_id = '${usuarioSinOperador}' AND status = 404;`), "todas con status 404").toBe(total);
  for (const { metodo, ruta } of cruces(S.id)) {
    expect(filas(`SELECT count(*) FROM operador_audit WHERE usuario_id = '${usuarioSinOperador}' AND metodo = '${metodo}' AND ruta = '/api/v1/${sinConsulta(ruta)}' AND status = 404;`), `${metodo} ${ruta}`).toBe(1);
  }

  // Los permitidos del operador: la fila del guard (status 200) Y la del cruce a la empresa (con tenant_objetivo).
  const operadorId = escalar(`SELECT id FROM usuarios WHERE email = '${process.env.E2E_OPERADOR_EMAIL}';`);
  expect(operadorId).toMatch(UUID);
  const api = await apiConToken(tokenDelOperador());
  const sobreS = (sql: string) => filas(`SELECT count(*) FROM operador_audit WHERE usuario_id = '${operadorId}' AND ${sql};`);
  try {
    const rutaConsumo = `operador/empresas/${S.id}/consumo?desde=2026-01-01T00:00:00Z&hasta=2026-12-31T00:00:00Z`;
    const guardAntes = sobreS(`ruta = '/api/v1/${sinConsulta(rutaConsumo)}' AND tenant_objetivo IS NULL AND status = 200`);
    const cruceAntes = sobreS(`ruta = '/api/v1/${sinConsulta(rutaConsumo)}' AND tenant_objetivo = '${S.id}'`);
    expect((await api.get(rutaConsumo)).status()).toBe(200);
    expect(sobreS(`ruta = '/api/v1/${sinConsulta(rutaConsumo)}' AND tenant_objetivo IS NULL AND status = 200`), "fila del guard").toBe(guardAntes + 1);
    expect(sobreS(`ruta = '/api/v1/${sinConsulta(rutaConsumo)}' AND tenant_objetivo = '${S.id}'`), "fila del cruce a la empresa").toBe(cruceAntes + 1);

    // Un cruce del operador a una empresa que NO existe: 404 y también deja fila (denegado por no existir).
    const fantasma = randomUUID();
    const rutaFantasma = `operador/empresas/${fantasma}/consumo?desde=2026-01-01T00:00:00Z&hasta=2026-12-31T00:00:00Z`;
    expect((await api.get(rutaFantasma)).status()).toBe(404);
    expect(sobreS(`ruta = '/api/v1/${sinConsulta(rutaFantasma)}'`), "el cruce a una empresa inexistente también deja fila").toBeGreaterThanOrEqual(1);
  } finally {
    await api.dispose();
  }
});
