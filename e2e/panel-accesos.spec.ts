import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { psql } from "./semilla.ts";

/**
 * "Quién puede mandar en mi nombre": llaves de API, hosts permitidos y endpoints de webhook (Task 9), contra la API y la
 * base de verdad. Sesión del ADMIN del global-setup: **0 logins**. No toca su techo ni su plan (ruling P4-I). Siembra por
 * SQL EN SU EMPRESA lo que no se puede crear por la pantalla (una llave usada, una revocada, un endpoint dado de baja) y
 * borra POR ID todo lo que sembró o creó (deuda 27).
 *
 * Tests seriales: el de la fuga final usa los secretos que crearon los tests de la llave y del endpoint.
 *
 * **Los secretos nunca van en un matcher mientras están en pantalla** (un matcher que falla imprime el valor): se leen con
 * `textContent()` y se comparan como booleanos.
 */
test.use({ storageState: "e2e/.auth/admin.json" });
test.describe.configure({ mode: "serial" });

const { tenantId, email } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { tenantId: string; email: string };
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tenantId)) throw new Error("admin-datos.json: tenantId que no es un UUID");
if (!/^[\w.+-]+@[\w.-]+$/.test(email)) throw new Error("admin-datos.json: email raro");

const S = randomUUID().slice(0, 8);
const llaves = { nueva: `Nueva ${S}`, sinHidratar: `Sin hidratar ${S}`, activa: `Activa ${S}`, usada: `Usada ${S}`, revocada: `Revocada ${S}` };
const sembradas = { activa: randomUUID(), usada: randomUUID(), revocada: randomUUID() };
const hooks = { activo: randomUUID(), baja: randomUUID() };
const urlActivo = `https://activo-${S}.example.org/hook`;
const urlBaja = `https://baja-${S}.example.org/hook`;
const urlNuevo = `https://example.com/t9-${S}`;
const host = `t9-${S}.example.org`;
/** Lo que la API NO manda y que la pantalla no puede mostrar: el hash de una llave, el secreto cifrado, el motivo y el autor de la baja. */
const MARCADORES = { hash: randomUUID(), secretoCifrado: randomUUID(), motivo: `motivo-${randomUUID()}` };

/** Ids de lo que creó la pantalla; se borran por id en el `afterAll`. */
const creados = { llaves: [] as string[], webhooks: [] as string[], hosts: [] as string[] };
/** Secretos en claro que mostró la pantalla (de los tests que los crean), para afirmar que no quedaron en ningún lado. */
const visto = { llave: "", secretoHook: "" };

const lista = (ids: string[]) => ids.map((i) => `'${i}'`).join(",");
const idPor = (tabla: string, columna: string, valor: string): string => {
  if (!/^[a-z_]+$/.test(tabla) || !/^[a-z_]+$/.test(columna) || /'/.test(valor)) throw new Error("idPor: argumento raro");
  return psql(`SELECT id FROM ${tabla} WHERE tenant_id = '${tenantId}' AND ${columna} = '${valor}';`).trim();
};

test.beforeAll(() => {
  psql(
    [
      `INSERT INTO api_keys (id, tenant_id, nombre, key_hash, key_prefix, scopes, tipos_canal)
         VALUES ('${sembradas.activa}', '${tenantId}', '${llaves.activa}', 'h-${randomUUID()}', 'convk_aaaa1111', ARRAY['MENSAJES_ENVIAR']::api_scope[], ARRAY['WHATSAPP']::canal_tipo[]);`,
      `INSERT INTO api_keys (id, tenant_id, nombre, key_hash, key_prefix, scopes, tipos_canal, ultimo_uso_en)
         VALUES ('${sembradas.usada}', '${tenantId}', '${llaves.usada}', '${MARCADORES.hash}', 'convk_bbbb2222', ARRAY['MENSAJES_LEER']::api_scope[], ARRAY['SMS']::canal_tipo[], '2026-03-04 12:00:00+00');`,
      `INSERT INTO api_keys (id, tenant_id, nombre, key_hash, key_prefix, scopes, tipos_canal, revocada_en)
         VALUES ('${sembradas.revocada}', '${tenantId}', '${llaves.revocada}', 'h-${randomUUID()}', 'convk_cccc3333', ARRAY['WEBHOOKS_ADMIN']::api_scope[], ARRAY[]::canal_tipo[], '2026-06-21 12:00:00+00');`,
      `INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
         VALUES ('${hooks.activo}', '${tenantId}', '${urlActivo}', '${MARCADORES.secretoCifrado}', ARRAY['MENSAJE_RECIBIDO']::webhook_evento[]);`,
      `INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos, activo, baja_por, baja_en, baja_motivo)
         VALUES ('${hooks.baja}', '${tenantId}', '${urlBaja}', 'cifrado-${randomUUID()}', ARRAY['MENSAJE_ESTADO']::webhook_evento[], false,
                 (SELECT id FROM usuarios WHERE email = '${email}'), '2026-05-17 12:00:00+00', '${MARCADORES.motivo}');`,
    ].join("\n"),
  );
});
test.afterAll(() => {
  const ids = (a: string[], b: string[] = []) => lista([...a, ...b]);
  psql(
    [
      `DELETE FROM api_keys WHERE tenant_id = '${tenantId}' AND id IN (${ids(Object.values(sembradas), creados.llaves)});`,
      `DELETE FROM webhooks_salientes WHERE tenant_id = '${tenantId}' AND id IN (${ids(Object.values(hooks), creados.webhooks)});`,
      creados.hosts.length ? `DELETE FROM hosts_permitidos WHERE tenant_id = '${tenantId}' AND id IN (${ids(creados.hosts)});` : "",
    ].join("\n"),
  );
});

const ficha = (page: Page, texto: string) => page.getByRole("listitem").filter({ hasText: texto });
const secretoEnPantalla = async (page: Page) => (await page.locator("[data-secreto]").textContent()) ?? "";

async function crearLlave(page: Page, nombre: string) {
  await page.getByLabel("Nombre", { exact: true }).fill(nombre);
  await page.getByLabel("Enviar mensajes").check();
  await page.getByLabel("WhatsApp").check();
  await page.getByRole("button", { name: "Crear llave" }).click();
}

test("las tres pantallas tienen su título", async ({ page }) => {
  for (const [ruta, titulo] of [["/llaves", "Llaves de API"], ["/hosts", "Hosts permitidos"], ["/webhooks", "Webhooks"]] as const) {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { name: titulo, level: 1, exact: true })).toBeVisible();
  }
});

test("la llave recién creada se muestra UNA vez y después sólo su prefijo", async ({ page }) => {
  await page.goto("/llaves");
  await crearLlave(page, llaves.nueva);
  await page.locator("[data-secreto]").waitFor();
  creados.llaves.push(idPor("api_keys", "nombre", llaves.nueva));
  const plaintext = await secretoEnPantalla(page);
  visto.llave = plaintext;

  // Es una llave de verdad: tiene la forma, y su hash es el que quedó guardado (no el secreto).
  expect(/^convk_[0-9a-f]{64}$/.test(plaintext)).toBe(true);
  const guardado = psql(`SELECT key_hash || '|' || key_prefix FROM api_keys WHERE id = '${creados.llaves[0]}';`).trim();
  expect(guardado).toBe(`${createHash("sha256").update(plaintext).digest("hex")}|${plaintext.slice(0, 14)}`);

  // En la lista de la misma pantalla aparece su prefijo y NO el secreto.
  const f = ficha(page, llaves.nueva);
  await expect(f).toContainText(`${plaintext.slice(0, 14)}…`);
  expect((await f.innerText()).includes(plaintext)).toBe(false);

  // Se muestra una vez: "Ya la guardé" lo saca, y recargar también.
  await page.getByRole("button", { name: "Ya la guardé" }).click();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  await page.reload();
  await expect(ficha(page, llaves.nueva)).toContainText(`${plaintext.slice(0, 14)}…`);
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.content()).includes(plaintext)).toBe(false);
  expect((await page.locator("body").innerText()).includes(plaintext)).toBe(false);
  expect(page.url().includes(plaintext)).toBe(false);
  // Ni en el HTML ni en el payload RSC que sirve el servidor.
  for (const rsc of [false, true]) {
    const r = await page.request.get("/llaves", { headers: rsc ? { RSC: "1" } : {} });
    const cuerpo = await r.text();
    expect(cuerpo.includes(llaves.nueva), `control rsc=${rsc}: es la pantalla`).toBe(true);
    expect(cuerpo.includes(plaintext), `secreto en /llaves rsc=${rsc}`).toBe(false);
  }
});

test("el envío de la llave no pone los campos en la URL, ni siquiera con JavaScript", async ({ page }) => {
  await page.goto("/llaves");
  const nombre = `Url ${S}`;
  await crearLlave(page, nombre);
  // Lo que pase primero: la llave aparece (la acción corrió) o la URL cambia (un GET nativo, sin `action`). La URL se juzga ANTES
  // de esperar nada más, para que el rojo sea por la URL y no por un tiempo de espera.
  await Promise.race([page.locator("[data-secreto]").waitFor({ timeout: 15_000 }), page.waitForURL(/\?/, { timeout: 15_000 })]).catch(() => {});
  expect(new URL(page.url()).search, "la URL del envío").toBe("");
  await page.locator("[data-secreto]").waitFor();
  creados.llaves.push(idPor("api_keys", "nombre", nombre));
});

test.describe("sin hidratar (lo que pasa si se envía antes de que cargue el JavaScript)", () => {
  test("el formulario de la llave manda un POST y nada viaja por la URL", async ({ page }) => {
    const pedidos: { metodo: string; url: string }[] = [];
    page.on("request", (r) => pedidos.push({ metodo: r.method(), url: r.url() }));
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    try {
      await page.goto("/llaves");
      await crearLlave(page, llaves.sinHidratar);
      await page.waitForLoadState("load");
      await expect.poll(() => pedidos.some((p) => p.metodo === "POST")).toBe(true);
      await expect.poll(() => idPor("api_keys", "nombre", llaves.sinHidratar)).not.toBe("");
      creados.llaves.push(idPor("api_keys", "nombre", llaves.sinHidratar));
      expect(pedidos.filter((p) => p.metodo === "GET").every((p) => !p.url.includes("scopes=") && !p.url.includes("nombre="))).toBe(true);
      expect(new URL(page.url()).search).toBe("");
    } finally {
      await page.goto("about:blank");
    }
  });
});

test("una llave revocada sigue en la lista, marcada, y no ofrece revocarse otra vez", async ({ page }) => {
  await page.goto("/llaves");
  const f = ficha(page, llaves.revocada);
  await expect(f).toContainText("Revocada el 21 jun 2026");
  await expect(f.getByRole("button", { name: "Revocar" })).toHaveCount(0);
  await expect(ficha(page, llaves.activa)).not.toContainText("Revocada");
  await expect(ficha(page, llaves.activa).getByRole("button", { name: "Revocar" })).toBeVisible();
});

test("revocar una llave activa la deja marcada y guardada en la base", async ({ page }) => {
  await page.goto("/llaves");
  await ficha(page, llaves.activa).getByRole("button", { name: "Revocar" }).click();
  await expect(ficha(page, llaves.activa)).toContainText("Revocada el");
  expect(psql(`SELECT revocada_en IS NOT NULL FROM api_keys WHERE id = '${sembradas.activa}';`).trim()).toBe("t");
});

test("la lista de llaves dice cuándo se usó cada una por última vez", async ({ page }) => {
  await page.goto("/llaves");
  await expect(ficha(page, llaves.usada)).toContainText("04 mar 2026");
  await expect(ficha(page, llaves.usada)).not.toContainText("nunca se usó");
  await expect(ficha(page, llaves.revocada)).toContainText("nunca se usó");
});

test("un endpoint dado de baja dice que lo dimos de baja y cuándo, sin más", async ({ page }) => {
  await page.goto("/webhooks");
  const f = ficha(page, urlBaja);
  // EXACTO, no "contiene": "sin más" es que la marca diga eso y nada detrás (ni un motivo, ni un autor).
  await expect(f.getByText("Lo dimos de baja")).toHaveText("Lo dimos de baja el 17 may 2026");
  await expect(ficha(page, urlActivo)).not.toContainText("dimos de baja");
  // Ni el motivo que escribió el operador ni quién fue: ni en lo que se ve ni en lo que sirve el servidor.
  const bajaPor = psql(`SELECT baja_por FROM webhooks_salientes WHERE id = '${hooks.baja}';`).trim();
  expect(/^[0-9a-f-]{36}$/.test(bajaPor)).toBe(true);
  expect(psql(`SELECT baja_motivo FROM webhooks_salientes WHERE id = '${hooks.baja}';`).trim()).toBe(MARCADORES.motivo);
  expect((await f.innerText()).includes(MARCADORES.motivo)).toBe(false);
  for (const rsc of [false, true]) {
    const cuerpo = await (await page.request.get("/webhooks", { headers: rsc ? { RSC: "1" } : {} })).text();
    expect(cuerpo.includes("Lo dimos de baja"), `control rsc=${rsc}`).toBe(true);
    expect(cuerpo.includes(MARCADORES.motivo), `motivo rsc=${rsc}`).toBe(false);
    expect(cuerpo.includes(bajaPor), `autor rsc=${rsc}`).toBe(false);
  }
});

test("agregar un host y quitarlo funciona con la sesión", async ({ page }) => {
  await page.goto("/hosts");
  await expect(page.getByText("Tu lista está vacía")).toBeVisible();
  await page.getByLabel("Host", { exact: true }).fill(host.toUpperCase());
  await page.getByRole("button", { name: "Agregar host" }).click();
  await expect(page.getByRole("status")).toContainText(host);
  creados.hosts.push(idPor("hosts_permitidos", "host", host));
  await expect(ficha(page, host)).toBeVisible();
  await expect(page.getByText("Sólo se puede mandar a los hosts de esta lista")).toBeVisible();

  await ficha(page, host).getByRole("button", { name: "Quitar" }).click();
  await expect(ficha(page, host)).toHaveCount(0);
  expect(idPor("hosts_permitidos", "host", host)).toBe("");
});

test("un host inválido se explica y no se guarda", async ({ page }) => {
  await page.goto("/hosts");
  await page.getByLabel("Host", { exact: true }).fill("https://malo.example.org/ruta");
  await page.getByRole("button", { name: "Agregar host" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "sin https://" })).toBeVisible();
  expect(psql(`SELECT count(*) FROM hosts_permitidos WHERE tenant_id = '${tenantId}' AND host LIKE 'https%';`).trim()).toBe("0");
});

test("un endpoint nuevo muestra su secreto UNA vez, y quitarlo lo borra", async ({ page }) => {
  await page.goto("/webhooks");
  await page.getByLabel("URL", { exact: true }).fill(urlNuevo);
  await page.getByLabel("Llega un mensaje").check();
  await page.getByRole("button", { name: "Registrar endpoint" }).click();
  await page.locator("[data-secreto]").waitFor();
  creados.webhooks.push(idPor("webhooks_salientes", "url", urlNuevo));
  const secreto = await secretoEnPantalla(page);
  visto.secretoHook = secreto;
  expect(secreto.length >= 32).toBe(true);
  // El que se muestra no es lo que quedó guardado: en la base va cifrado.
  expect(psql(`SELECT secreto_cifrado FROM webhooks_salientes WHERE id = '${creados.webhooks[0]}';`).includes(secreto)).toBe(false);
  expect((await ficha(page, urlNuevo).innerText()).includes(secreto)).toBe(false);

  await page.reload();
  await expect(ficha(page, urlNuevo)).toBeVisible();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.content()).includes(secreto)).toBe(false);

  await ficha(page, urlNuevo).getByRole("button", { name: "Quitar" }).click();
  await expect(ficha(page, urlNuevo)).toHaveCount(0);
  expect(idPor("webhooks_salientes", "url", urlNuevo)).toBe("");
});

test("ninguna de las tres pantallas trae un secreto en el HTML servido", async ({ page }) => {
  // Los secretos que mostraron los dos tests de arriba tienen que existir: si no, esta aserción no mira nada.
  expect(visto.llave.startsWith("convk_")).toBe(true);
  expect(visto.secretoHook.length >= 32).toBe(true);
  const jwt = (JSON.parse(readFileSync("e2e/.auth/admin.json", "utf8")) as { cookies: { name: string; value: string }[] }).cookies.find((c) => c.name === "conversa_sesion")?.value ?? "";
  expect(jwt.split(".").length).toBe(3);

  const secretos = { llave: visto.llave, secretoHook: visto.secretoHook, jwt, ...MARCADORES };
  const controles: Record<string, string[]> = {
    "/llaves": [llaves.usada, "convk_bbbb2222"],
    "/hosts": ["Hosts permitidos"],
    "/webhooks": [urlActivo, urlBaja],
  };
  for (const [ruta, control] of Object.entries(controles)) {
    for (const rsc of [false, true]) {
      const r = await page.request.get(ruta, { headers: rsc ? { RSC: "1" } : {} });
      expect(r.status(), `${ruta} rsc=${rsc}`).toBe(200);
      const cuerpo = await r.text();
      for (const c of control) expect(cuerpo.includes(c), `control ${ruta} rsc=${rsc}: es la pantalla (${c})`).toBe(true);
      for (const [nombre, valor] of Object.entries(secretos)) expect(cuerpo.includes(valor), `${nombre} en ${ruta} rsc=${rsc}`).toBe(false);
    }
  }
});
