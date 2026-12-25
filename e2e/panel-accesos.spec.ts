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
 * **Los secretos nunca están en pantalla cuando un matcher puede fallar**: un matcher que falla imprime el valor, y Playwright
 * escribe el snapshot ARIA de la página en `test-results/**\/error-context.md`. Por eso cada test lee el valor con `textContent()`,
 * junta lo que necesita COMO BOOLEANOS, cierra la caja ("Ya la guardé") o sale de la página, y recién entonces afirma.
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
/**
 * CANARIO DEL CONTRATO CON LA API, no una protección de la consola: el hash de una llave, el secreto cifrado y el motivo y el
 * autor de la baja NO pueden fallar por un error de la consola (la API no los manda y las tres pantallas son Server Components,
 * que no serializan props). Se ponen rojos si la API EMPIEZA a mandarlos y la pantalla los pinta. Lo que SÍ cae por un error de
 * la consola: el texto exacto de la baja, el secreto recién creado tras recargar o navegar, el JWT y la URL del envío.
 */
const MARCADORES = { hash: randomUUID(), secretoCifrado: randomUUID(), motivo: `motivo-${randomUUID()}` };

/** Ids de lo que creó la pantalla; se borran por id en el `afterAll`. */
const creados = { llaves: [] as string[], webhooks: [] as string[], hosts: [] as string[] };
const hostSembrado = `t9b-${S}.example.org`;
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
                 (SELECT id FROM usuarios WHERE es_operador LIMIT 1), '2026-05-17 12:00:00+00', '${MARCADORES.motivo}');`,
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
/** Una fila de la tabla de llaves o de webhooks (las de hosts siguen siendo fichas de una lista). */
const fila = (page: Page, texto: string) => page.getByRole("row").filter({ hasText: texto });
/** El primer paso de borrar/revocar: el botón de la fila abre un diálogo (que vive fuera de la fila, en un portal). */
const abrirDialogo = async (f: ReturnType<typeof fila>, etiqueta: string) => {
  // Antes de hidratar la fila trae un <details> (sin JavaScript): hay que esperar al botón de verdad.
  await expect(f.locator("summary")).toHaveCount(0);
  await f.getByText(etiqueta, { exact: true }).click();
};
const secretoEnPantalla = async (page: Page) => (await page.locator("[data-secreto]").textContent()) ?? "";
/** El primer paso de una confirmación: abrir el resumen ("Quitar", "Revocar"). Exacto: "Sí, quitar" contiene "quitar". */
const abrirConfirmacion = (f: ReturnType<typeof ficha>, etiqueta: string) => f.getByText(etiqueta, { exact: true }).click();
/** Cierra la caja del secreto: desde acá un matcher que falle ya no tiene el valor en la página. */
const cerrarCaja = async (page: Page) => {
  await page.getByRole("button", { name: "Ya la guardé" }).click();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
};
/** ¿Algún hook del componente que contiene `#id` (o de sus ancestros) retiene `secreto` en su estado? Camina el árbol de React. */
const estadoRetiene = (page: Page, id: string, secreto: string) =>
  page.evaluate(
    ([elId, s]) => {
      const el = document.getElementById(elId) as unknown as Record<string, unknown> | null;
      const clave = el && Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
      type Fibra = { memoizedState: unknown; return: Fibra | null; alternate: Fibra | null };
      const visto = new WeakSet<object>();
      let nodos = 0;
      // Búsqueda dentro del estado de un hook, con visitados (el estado de la acción cuelga de varios lugares) y sin entrar a nodos del DOM.
      const contiene = (v: unknown): boolean => {
        if (typeof v === "string") return v.includes(s);
        if (!v || typeof v !== "object" || visto.has(v) || ++nodos > 20_000 || v instanceof Node) return false;
        visto.add(v);
        for (const [k, x] of Object.entries(v)) if (!k.startsWith("__react") && contiene(x)) return true;
        return false;
      };
      for (let f = clave ? (el![clave] as Fibra) : null; f; f = f.return) {
        // `__reactFiber$` puede apuntar a la fibra vieja de un par (current/alternate): se miran las dos.
        for (const g of [f, f.alternate]) {
          let hook = g?.memoizedState as { next?: unknown } | null | undefined;
          for (let n = 0; hook && typeof hook === "object" && "next" in hook && n < 100; n++) {
            if (contiene(hook)) return true;
            hook = hook.next as typeof hook;
          }
        }
      }
      return false;
    },
    [id, secreto],
  );
const irPorElRouter = (page: Page, ruta: string) => page.evaluate((r) => (window as unknown as { next: { router: { push(r: string): void } } }).next.router.push(r), ruta);

async function crearLlave(page: Page, nombre: string, comoEs: "click" | "dblclick" = "click") {
  await page.getByLabel("Nombre", { exact: true }).filter({ visible: true }).fill(nombre);
  await page.getByLabel("Enviar mensajes").filter({ visible: true }).check();
  await page.getByLabel("WhatsApp").filter({ visible: true }).check();
  await page.getByRole("button", { name: "Crear llave" })[comoEs]();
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
  // Todo lo que necesita el valor, como booleanos y ANTES de cerrar; nada se afirma con la caja a la vista.
  const guardado = psql(`SELECT key_hash || '|' || key_prefix FROM api_keys WHERE id = '${creados.llaves[0]}';`).trim();
  const formaOk = /^convk_[0-9a-f]{64}$/.test(plaintext);
  const guardadoOk = guardado === `${createHash("sha256").update(plaintext).digest("hex")}|${plaintext.slice(0, 14)}`;
  await cerrarCaja(page);

  // Es una llave de verdad: tiene la forma, y su hash es el que quedó guardado (no el secreto).
  expect(formaOk).toBe(true);
  expect(guardadoOk).toBe(true);
  // En la lista de la misma pantalla aparece su prefijo y NO el secreto.
  const f = fila(page, llaves.nueva);
  await expect(f).toContainText(`${plaintext.slice(0, 14)}…`);
  expect((await f.innerText()).includes(plaintext)).toBe(false);

  await page.reload();
  await expect(fila(page, llaves.nueva)).toContainText(`${plaintext.slice(0, 14)}…`);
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

test("tras 'Ya la guardé' el secreto no queda en el estado del cliente, ni vuelve al ir a otra pantalla y volver", async ({ page }) => {
  await page.goto("/llaves");
  const nombre = `Ida y vuelta ${S}`;
  await crearLlave(page, nombre);
  await page.locator("[data-secreto]").waitFor();
  creados.llaves.push(idPor("api_keys", "nombre", nombre));
  const plaintext = await secretoEnPantalla(page);
  // Control: mientras la caja está abierta, el estado SÍ lo tiene (si no, la aserción de abajo no mira nada).
  const conCaja = await estadoRetiene(page, "llave-nombre", plaintext);
  const foco = await page.evaluate(() => document.activeElement?.hasAttribute("data-secreto") ?? false);
  const anunciado = await page.getByRole("status").first().innerText();
  await cerrarCaja(page);

  expect(conCaja, "control: el estado retiene el secreto mientras se muestra").toBe(true);
  // Anuncia el EVENTO, no el valor; el foco va al campo que lo contiene.
  expect(foco).toBe(true);
  expect(anunciado.includes("se muestra una sola vez")).toBe(true);
  expect(anunciado.includes(plaintext)).toBe(false);
  expect(await estadoRetiene(page, "llave-nombre", plaintext), "el estado de la acción sigue vivo tras cerrar").toBe(false);

  // Ida y vuelta por el router del cliente (no una carga nueva: ésa descarta todo igual).
  await irPorElRouter(page, "/hosts");
  await page.waitForURL(/\/hosts$/);
  await page.goBack();
  await page.waitForURL(/\/llaves$/);
  await expect(fila(page, nombre)).toBeVisible();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.locator("body").innerText()).includes(plaintext)).toBe(false);
  expect(await estadoRetiene(page, "llave-nombre", plaintext), "tras volver").toBe(false);
});

test("sin cerrar la caja: ir a otra sección y volver con «Atrás» no trae la llave de vuelta", async ({ page }) => {
  await page.goto("/llaves");
  const nombre = `Atras ${S}`;
  await crearLlave(page, nombre);
  await page.locator("[data-secreto]").waitFor();
  creados.llaves.push(idPor("api_keys", "nombre", nombre));
  const plaintext = await secretoEnPantalla(page);
  // Navegación del cliente (Activity deja la pantalla oculta, viva): sin cerrar la caja.
  await irPorElRouter(page, "/hosts");
  await page.waitForURL(/\/hosts$/);
  await page.goBack();
  await page.waitForURL(/\/llaves$/);
  await expect(fila(page, nombre)).toBeVisible();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.content()).includes(plaintext)).toBe(false);
});

test("sin cerrar la caja: el secreto de un endpoint tampoco vuelve con «Atrás»", async ({ page }) => {
  const url = `https://example.com/atras-${S}`;
  await page.goto("/webhooks");
  await page.getByLabel("URL", { exact: true }).filter({ visible: true }).fill(url);
  await page.getByLabel("Llega un mensaje").filter({ visible: true }).check();
  await page.getByRole("button", { name: "Registrar endpoint" }).click();
  await page.locator("[data-secreto]").waitFor();
  creados.webhooks.push(idPor("webhooks_salientes", "url", url));
  const secreto = await secretoEnPantalla(page);
  await irPorElRouter(page, "/hosts");
  await page.waitForURL(/\/hosts$/);
  await page.goBack();
  await page.waitForURL(/\/webhooks$/);
  await expect(fila(page, url)).toBeVisible();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.content()).includes(secreto)).toBe(false);
  // Se deja la lista como estaba: el endpoint se quita.
  await abrirDialogo(fila(page, url), "Quitar");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(fila(page, url)).toHaveCount(0);
});

test("un doble clic en 'Crear llave' crea UNA llave, no dos", async ({ page }) => {
  await page.goto("/llaves");
  const nombre = `Doble ${S}`;
  await crearLlave(page, nombre, "dblclick");
  await page.locator("[data-secreto]").waitFor();
  await cerrarCaja(page);
  const ids = psql(`SELECT id FROM api_keys WHERE tenant_id = '${tenantId}' AND nombre = '${nombre}';`).trim().split("\n").filter(Boolean);
  creados.llaves.push(...ids);
  expect(ids).toHaveLength(1);
});

test("el envío de la llave no pone los campos en la URL, ni siquiera con JavaScript", async ({ page }) => {
  await page.goto("/llaves");
  const nombre = `Url ${S}`;
  await crearLlave(page, nombre);
  // Lo que pase primero: la llave aparece (la acción corrió) o la URL cambia (un GET nativo, sin `action`). La URL se juzga ANTES
  // de esperar nada más, para que el rojo sea por la URL y no por un tiempo de espera.
  await Promise.race([page.locator("[data-secreto]").waitFor({ timeout: 15_000 }), page.waitForURL(/\?/, { timeout: 15_000 })]).catch(() => {});
  const busqueda = new URL(page.url()).search;
  if (busqueda === "") {
    await page.locator("[data-secreto]").waitFor();
    await cerrarCaja(page);
  }
  expect(busqueda, "la URL del envío").toBe("");
  creados.llaves.push(idPor("api_keys", "nombre", nombre));
});

test.describe("sin hidratar (lo que pasa si se envía antes de que cargue el JavaScript)", () => {
  test("el formulario de la llave manda un POST y nada viaja por la URL", async ({ page }) => {
    const pedidos: { metodo: string; url: string }[] = [];
    page.on("request", (r) => pedidos.push({ metodo: r.method(), url: r.url() }));
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    // Sin JavaScript no hay "Ya la guardé": la respuesta al POST trae la llave en la página. Se junta lo que se afirma y se SALE de
    // la página antes de afirmar, para que un fallo no deje el secreto en el snapshot de `test-results`.
    let hizoPost = false;
    let getConCampos = true;
    let busqueda = "?";
    let id = "";
    try {
      await page.goto("/llaves");
      await crearLlave(page, llaves.sinHidratar);
      await page.waitForLoadState("load");
      await expect.poll(() => pedidos.some((p) => p.metodo === "POST")).toBe(true).catch(() => {});
      await expect.poll(() => idPor("api_keys", "nombre", llaves.sinHidratar)).not.toBe("").catch(() => {});
      id = idPor("api_keys", "nombre", llaves.sinHidratar);
      hizoPost = pedidos.some((p) => p.metodo === "POST");
      getConCampos = pedidos.filter((p) => p.metodo === "GET").some((p) => p.url.includes("scopes=") || p.url.includes("nombre="));
      busqueda = new URL(page.url()).search;
    } finally {
      await page.goto("about:blank");
    }
    if (id) creados.llaves.push(id);
    expect(hizoPost, "hubo un POST").toBe(true);
    expect(id, "la llave se creó").not.toBe("");
    expect(getConCampos, "algún GET llevó los campos").toBe(false);
    expect(busqueda).toBe("");
  });

  // M-4: las tres acciones destructivas pasaron de `<form action={accion}>` a `useActionState`, otro mecanismo para el envío sin
  // hidratar. Quitar un host (los hosts sembrados no son secretos: se puede mirar la página) por el camino de un cliente que
  // confirma antes de que cargue el JavaScript: el POST sale y la fila se va de la base.
  test("confirmar 'Sí, quitar' en un host manda un POST y lo quita", async ({ page }) => {
    const hostPropio = `t9c-${S}.example.org`;
    const idPropio = randomUUID();
    psql(`INSERT INTO hosts_permitidos (id, tenant_id, host) VALUES ('${idPropio}', '${tenantId}', '${hostPropio}');`);
    creados.hosts.push(idPropio);
    const pedidos: string[] = [];
    page.on("request", (r) => pedidos.push(r.method()));
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    try {
      await page.goto("/hosts");
      await abrirConfirmacion(ficha(page, hostPropio), "Quitar"); // un <details> abre sin JavaScript
      await ficha(page, hostPropio).getByRole("button", { name: "Sí, quitar" }).click();
      await page.waitForLoadState("load");
      await expect.poll(() => psql(`SELECT count(*) FROM hosts_permitidos WHERE id = '${idPropio}';`).trim()).toBe("0");
      expect(pedidos.filter((m) => m === "POST").length, "hubo un POST").toBeGreaterThanOrEqual(1);
    } finally {
      await page.goto("about:blank");
    }
  });

  // Revocar una llave y quitar un endpoint: la fila ofrece, antes de hidratar, un <details> con un <form action> (ConfirmarSinJs).
  test("confirmar 'Sí, revocar' en una llave manda un POST y la revoca", async ({ page }) => {
    const nombre = `Sin JS revocar ${S}`;
    const id = randomUUID();
    psql(`INSERT INTO api_keys (id, tenant_id, nombre, key_hash, key_prefix, scopes, tipos_canal)
          VALUES ('${id}', '${tenantId}', '${nombre}', 'h-${randomUUID()}', 'convk_dddd4444', ARRAY['MENSAJES_ENVIAR']::api_scope[], ARRAY['WHATSAPP']::canal_tipo[]);`);
    creados.llaves.push(id);
    const pedidos: string[] = [];
    page.on("request", (r) => pedidos.push(r.method()));
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    try {
      await page.goto("/llaves");
      await fila(page, nombre).getByText("Revocar", { exact: true }).click(); // un <details> abre sin JavaScript
      await fila(page, nombre).getByRole("button", { name: "Sí, revocar" }).click();
      await page.waitForLoadState("load");
      await expect.poll(() => psql(`SELECT revocada_en IS NOT NULL FROM api_keys WHERE id = '${id}';`).trim()).toBe("t");
      expect(pedidos.filter((m) => m === "POST").length, "hubo un POST").toBeGreaterThanOrEqual(1);
    } finally {
      await page.goto("about:blank");
    }
  });

  test("confirmar 'Sí, quitar' en un endpoint manda un POST y lo quita", async ({ page }) => {
    const url = `https://sinjs-${S}.example.org/hook`;
    const id = randomUUID();
    psql(`INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
          VALUES ('${id}', '${tenantId}', '${url}', 'no-es-un-secreto', ARRAY['MENSAJE_RECIBIDO']::webhook_evento[]);`);
    creados.webhooks.push(id);
    const pedidos: string[] = [];
    page.on("request", (r) => pedidos.push(r.method()));
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    try {
      await page.goto("/webhooks");
      await fila(page, url).getByText("Quitar", { exact: true }).click(); // un <details> abre sin JavaScript
      await fila(page, url).getByRole("button", { name: "Sí, quitar" }).click();
      await page.waitForLoadState("load");
      await expect.poll(() => psql(`SELECT count(*) FROM webhooks_salientes WHERE id = '${id}';`).trim()).toBe("0");
      expect(pedidos.filter((m) => m === "POST").length, "hubo un POST").toBeGreaterThanOrEqual(1);
    } finally {
      await page.goto("about:blank");
    }
  });
});

/** El elemento con el foco, como `{ rol, texto }`: el foco tiene que estar en lo mismo que se anuncia, no en `<body>` (M7). */
const conFoco = (page: Page) =>
  page.evaluate(() => ({ rol: document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName ?? "", texto: document.activeElement?.textContent ?? "" }));

test("una llave revocada se ve con el filtro Revocadas o Todas, marcada, y no ofrece revocarse otra vez", async ({ page }) => {
  await page.goto("/llaves");
  await expect(fila(page, llaves.revocada)).toHaveCount(0); // por defecto sólo las activas
  await page.goto("/llaves?estado=revocadas");
  await expect(fila(page, llaves.activa)).toHaveCount(0);
  await page.goto("/llaves?estado=todas");
  const f = fila(page, llaves.revocada);
  await expect(f).toContainText("Revocada el 21 jun 2026");
  await expect(f.getByText("Revocar", { exact: true })).toHaveCount(0);
  await expect(fila(page, llaves.activa)).not.toContainText("Revocada");
  await expect(fila(page, llaves.activa).getByText("Revocar", { exact: true })).toBeVisible();
});

test("revocar pide confirmación que dice qué pasa, y sólo al confirmar la revoca", async ({ page }) => {
  await page.goto("/llaves?estado=todas");
  const f = fila(page, llaves.activa);
  await abrirDialogo(f, "Revocar");
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toContainText("deja de poder entrar en el acto");
  // Abrir el diálogo NO revoca: sigue activa en la base.
  expect(psql(`SELECT revocada_en IS NULL FROM api_keys WHERE id = '${sembradas.activa}';`).trim()).toBe("t");
  await dialogo.getByRole("button", { name: "Sí, revocar" }).click();
  await expect(f).toContainText("Revocada el");
  // M7: el foco no se cae a <body>: va al resultado, que es lo que se anuncia (una región viva de la pantalla, fuera de la fila).
  const resultado = page.getByRole("status").filter({ hasText: "Revocaste la llave" });
  await expect(resultado).toBeFocused();
  expect(await conFoco(page)).toEqual({ rol: "status", texto: "Revocaste la llave: ya no puede entrar." });
  expect(psql(`SELECT revocada_en IS NOT NULL FROM api_keys WHERE id = '${sembradas.activa}';`).trim()).toBe("t");
});

test("la lista de llaves dice cuándo se usó cada una por última vez", async ({ page }) => {
  await page.goto("/llaves?estado=todas");
  await expect(fila(page, llaves.usada)).toContainText("04 mar 2026");
  await expect(fila(page, llaves.usada)).not.toContainText("nunca se usó");
  await expect(fila(page, llaves.revocada)).toContainText("nunca se usó");
});

test("un endpoint dado de baja dice que lo dimos de baja y cuándo, sin más, y no se ofrece quitarlo", async ({ page }) => {
  await page.goto("/webhooks");
  const f = fila(page, urlBaja);
  // EXACTO, no "contiene": "sin más" es que la marca diga eso y nada detrás (ni un motivo, ni un autor).
  await expect(f.getByText("Lo dimos de baja")).toHaveText("Lo dimos de baja el 17 may 2026");
  await expect(fila(page, urlActivo)).not.toContainText("dimos de baja");
  // Quitarlo borraría la constancia de la baja (quién y por qué): el cliente no puede.
  await expect(f.getByText("Quitar", { exact: true })).toHaveCount(0);
  await expect(f).toContainText("no se puede quitar desde acá");
  await expect(fila(page, urlActivo).getByText("Quitar", { exact: true })).toBeVisible();
  // CANARIO DEL CONTRATO CON LA API (ver MARCADORES): ni el motivo ni el autor, en lo visible ni en lo que sirve el servidor.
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

// Next deja copias ocultas de la pantalla (Activity): los textos se buscan sólo entre los visibles.
test("agregar un host y quitarlo funciona con la sesión; el último dice que se abre a cualquier destino", async ({ page }) => {
  await page.goto("/hosts");
  await expect(page.getByText("Tu lista está vacía").filter({ visible: true })).toBeVisible();
  await page.getByLabel("Host", { exact: true }).fill(host.toUpperCase());
  await page.getByRole("button", { name: "Agregar host" }).click();
  // Hay dos regiones vivas en esta pantalla (el párrafo de la política y el aviso de "ahora se puede mandar a"): se elige por su texto.
  await expect(page.getByRole("status").filter({ hasText: "Ahora se puede mandar a" })).toContainText(host);
  creados.hosts.push(idPor("hosts_permitidos", "host", host));
  await expect(ficha(page, host)).toBeVisible();
  await expect(page.getByText("Sólo se puede mandar a los hosts de esta lista").filter({ visible: true })).toBeVisible();
  // M-1: AGREGAR cambia la región de política igual que quitar, pero el foco no es suyo (es del aviso del alta). Es lo único que
  // prueba el guardia `hayAccionPendiente()` de `RegionDeResultado`: sin él, el foco salta acá. Un "no enfocado" necesita dejar
  // pasar el efecto (corre después de pintar): la pausa es a propósito.
  await page.waitForTimeout(300);
  await expect(page.getByRole("status").filter({ hasText: "Sólo se puede mandar a los hosts de esta lista" })).not.toBeFocused();

  // Con dos hosts, quitar uno es quitar uno: la confirmación lo dice y NO habla de abrir la política.
  psql(`INSERT INTO hosts_permitidos (tenant_id, host) VALUES ('${tenantId}', '${hostSembrado}');`);
  creados.hosts.push(idPor("hosts_permitidos", "host", hostSembrado));
  await page.reload();
  await abrirDialogo(ficha(page, host), "Quitar");
  await expect(page.getByRole("dialog")).toContainText(`dejará de poder mandar a ${host}`);
  await expect(page.getByRole("dialog")).not.toContainText("CUALQUIER");
  expect(idPor("hosts_permitidos", "host", host)).not.toBe(""); // abrir la confirmación no quita nada
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  // Con el diálogo abierto la ficha queda fuera del árbol accesible: sin esperar a que cierre, la base se mira antes de tiempo.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(ficha(page, host)).toHaveCount(0);
  expect(idPor("hosts_permitidos", "host", host)).toBe("");
  // M7: la ficha se fue con el foco; va a la región viva de la página (que no se va), con el recuento nuevo.
  await expect(page.getByRole("status").filter({ hasText: "(1 host)" })).toBeFocused();

  // El ÚLTIMO: la confirmación nombra la consecuencia (fail-open), con esas palabras.
  const ultimo = ficha(page, hostSembrado);
  await abrirDialogo(ultimo, "Quitar");
  await expect(page.getByRole("dialog")).toContainText("último host de la lista");
  await expect(page.getByRole("dialog")).toContainText("CUALQUIER destino público");
  expect(idPor("hosts_permitidos", "host", hostSembrado)).not.toBe("");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(ultimo).toHaveCount(0);
  await expect(page.getByText("Tu lista está vacía").filter({ visible: true })).toBeVisible();
  // El cambio de política (de "sólo esta lista" a "cualquier destino público") lo dice una región viva, no sólo el texto: M7.
  await expect(page.getByRole("status").filter({ hasText: "se puede mandar a cualquier destino público" })).toBeVisible();
  expect(idPor("hosts_permitidos", "host", hostSembrado)).toBe("");
});

test("el aviso del alta no sobrevive a que el host que nombra se vaya de la lista", async ({ page }) => {
  // Visto a ojo mirando la pantalla con datos reales, no por un test: el aviso "Ahora se puede mandar a X" vive en el estado
  // del formulario, que NO se desmonta cuando la lista cambia. Agregar X y quitarlo después dejaba el aviso en pantalla,
  // debajo de una lista sin X y de un párrafo de política que decía lo contrario. En la pantalla que decide a qué destinos
  // se puede mandar, dos mensajes que se contradicen no son un detalle.
  //
  // **Sin recargar en el medio, a propósito**: una recarga remonta el formulario y borra el estado, así que el test pasaría
  // sin probar nada. El segundo alta es lo que mantiene vivo el aviso hasta el momento de quitar.
  const a = `t9c-${S}.example.org`;
  const b = `t9d-${S}.example.org`;
  await page.goto("/hosts");
  for (const h of [a, b]) {
    await page.getByLabel("Host", { exact: true }).fill(h);
    await page.getByRole("button", { name: "Agregar host" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Ahora se puede mandar a" })).toContainText(h);
    creados.hosts.push(idPor("hosts_permitidos", "host", h));
  }
  await abrirDialogo(ficha(page, b), "Quitar");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(ficha(page, b)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Ahora se puede mandar a" })).toHaveCount(0);
  // Y el que sigue en la lista sigue estando: lo que se fue es el aviso, no el host.
  await expect(ficha(page, a)).toBeVisible();

  // Devolver la lista a vacía ANTES de terminar, no en el `afterAll`: mientras haya un host permitido, registrar un webhook
  // a cualquier otro destino falla (la API lo exige, y la pantalla lo explica). Este archivo es serial, así que un host
  // olvidado acá se lo come el test de webhooks de más abajo —y se vería como un fallo de ESE test, no de éste.
  await abrirDialogo(ficha(page, a), "Quitar");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(ficha(page, a)).toHaveCount(0);
  await expect(page.getByText("Tu lista está vacía")).toBeVisible();
});

test("la página vieja no abre la política en silencio: quitar el que en realidad es el último pide confirmarlo (deuda 31)", async ({ page }) => {
  // El escenario de la deuda, tal cual: la página se dibuja con DOS hosts, así que ninguna ficha advierte nada. Mientras
  // tanto otra pestaña (acá, la base) quita uno. La persona quita "el otro" creyendo que no es el último. Antes la API lo
  // borraba y la política se abría sin que nadie lo confirmara. Ahora la API, que sabe que es el último, dice que no.
  const viejo = `t9e-${S}.example.org`;
  const queda = `t9f-${S}.example.org`;
  psql(`INSERT INTO hosts_permitidos (tenant_id, host) VALUES ('${tenantId}', '${viejo}'), ('${tenantId}', '${queda}');`);
  creados.hosts.push(idPor("hosts_permitidos", "host", viejo), idPor("hosts_permitidos", "host", queda));
  await page.goto("/hosts");
  await expect(ficha(page, queda)).toBeVisible();

  psql(`DELETE FROM hosts_permitidos WHERE id = '${idPor("hosts_permitidos", "host", viejo)}';`); // "la otra pestaña"

  await abrirDialogo(ficha(page, queda), "Quitar");
  await expect(page.getByRole("dialog")).not.toContainText("CUALQUIER"); // la página vieja cree que no es el último
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();

  // No se quitó, y se dice por qué con la consecuencia; la lista se releyó, así que la ficha ya advierte de verdad.
  await expect(page.getByRole("dialog").getByRole("alert").filter({ hasText: "es el último host" })).toContainText("CUALQUIER destino público");
  expect(idPor("hosts_permitidos", "host", queda)).not.toBe("");
  // La confirmación queda ABIERTA, y ahora con la advertencia de verdad a la vista.
  await expect(page.getByRole("dialog").getByText("Es el último host de la lista")).toBeVisible();

  // Y confirmando con esa advertencia a la vista, se quita: no es un callejón sin salida. Esto además prueba que el botón
  // usa la acción RELIGADA por el redibujo (en `true`) y no la vieja: con la vieja, volvería a dar 409 para siempre.
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(page.getByText("Tu lista está vacía")).toBeVisible();
  expect(idPor("hosts_permitidos", "host", queda)).toBe("");
});

test("un host inválido se explica y no se guarda", async ({ page }) => {
  await page.goto("/hosts");
  await page.getByLabel("Host", { exact: true }).fill("https://malo.example.org/ruta");
  await page.getByRole("button", { name: "Agregar host" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "sin https://" })).toBeVisible();
  expect(psql(`SELECT count(*) FROM hosts_permitidos WHERE tenant_id = '${tenantId}' AND host LIKE 'https%';`).trim()).toBe("0");
});

test("quitar un endpoint pide confirmación que dice qué se pierde", async ({ page }) => {
  await page.goto("/webhooks");
  const f = fila(page, urlActivo);
  await abrirDialogo(f, "Quitar");
  await expect(page.getByRole("dialog")).toContainText("se borra el endpoint, con su secreto y sus entregas");
  expect(psql(`SELECT count(*) FROM webhooks_salientes WHERE id = '${hooks.activo}';`).trim()).toBe("1");
});

test("un endpoint nuevo muestra su secreto UNA vez, y quitarlo lo borra", async ({ page }) => {
  await page.goto("/webhooks");
  await page.getByLabel("URL", { exact: true }).filter({ visible: true }).fill(urlNuevo);
  await page.getByLabel("Llega un mensaje").filter({ visible: true }).check();
  await page.getByRole("button", { name: "Registrar endpoint" }).click();
  await page.locator("[data-secreto]").waitFor();
  creados.webhooks.push(idPor("webhooks_salientes", "url", urlNuevo));
  const secreto = await secretoEnPantalla(page);
  visto.secretoHook = secreto;
  const largoOk = secreto.length >= 32;
  // El que se muestra no es lo que quedó guardado: en la base va cifrado.
  const cifradoOk = !psql(`SELECT secreto_cifrado FROM webhooks_salientes WHERE id = '${creados.webhooks[0]}';`).includes(secreto);
  const retenido = await estadoRetiene(page, "webhook-url", secreto);
  await cerrarCaja(page);

  expect(largoOk).toBe(true);
  expect(cifradoOk).toBe(true);
  expect(retenido, "control: el estado lo tiene mientras se muestra").toBe(true);
  expect(await estadoRetiene(page, "webhook-url", secreto), "tras cerrar").toBe(false);
  expect((await fila(page, urlNuevo).innerText()).includes(secreto)).toBe(false);

  await page.reload();
  await expect(fila(page, urlNuevo)).toBeVisible();
  await expect(page.locator("[data-secreto]")).toHaveCount(0);
  expect((await page.content()).includes(secreto)).toBe(false);

  await abrirDialogo(fila(page, urlNuevo), "Quitar");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, quitar" }).click();
  await expect(fila(page, urlNuevo)).toHaveCount(0);
  await expect.poll(() => idPor("webhooks_salientes", "url", urlNuevo)).toBe("");
  // M7: el foco no queda en <body>: va al recuento (región viva) de la lista, que sigue ahí.
  await expect(page.getByRole("status").filter({ hasText: /endpoints? registrados?/ })).toBeFocused();
});

test("ninguna de las tres pantallas trae un secreto en el HTML servido", async ({ page }) => {
  // Los secretos que mostraron los tests de arriba tienen que existir: si no, esta aserción no mira nada.
  expect(visto.llave.startsWith("convk_")).toBe(true);
  expect(visto.secretoHook.length >= 32).toBe(true);
  const jwt = (JSON.parse(readFileSync("e2e/.auth/admin.json", "utf8")) as { cookies: { name: string; value: string }[] }).cookies.find((c) => c.name === "conversa_sesion")?.value ?? "";
  expect(jwt.split(".").length).toBe(3);

  // Los de la CONSOLA (pueden fallar por un error suyo) y el CANARIO del contrato con la API (ver MARCADORES).
  const secretos = { "secreto de la llave recién creada": visto.llave, "secreto del endpoint recién creado": visto.secretoHook, jwt, "canario API: hash": MARCADORES.hash, "canario API: secreto cifrado": MARCADORES.secretoCifrado, "canario API: motivo": MARCADORES.motivo };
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
