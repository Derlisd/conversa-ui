import { lookup } from "node:dns/promises";
import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { crearWebhookReal, limpiar, nuevaEmpresa, psql, restringirDestinos, sembrarEmpresa, sembrarEntrega, sembrarRendidasEnBloque, sembrarWebhook } from "./semilla.ts";

/**
 * Entregas y el hilo contra la API, la cola y la base de verdad (Task 11).
 *
 * **Los tests son SERIALES e interdependientes** (el del flujo real consume la entrega que el primero miró
 * vacía; el del lote deja entregas que el siguiente no debe tocar): correr uno solo con `-g` da resultados
 * que no significan nada. Se corre el ARCHIVO entero.
 *
 * Qué es real y qué no:
 *   - El flujo "rendida de verdad" (A) usa un webhook creado por la API hacia `https://example.com/...`, que
 *     contesta 405 a todo POST: cinco intentos reales por el procesador, con su backoff real (unos 30 s). Un
 *     servidor local no sirve: la validación de destino de la API rechaza `localhost` y las redes privadas
 *     (es justo lo que protege), y el hilo sólo tiene algo que dibujar si los intentos ocurrieron de verdad.
 *   - Los lotes (C, D) usan un webhook real al que después se le restringen los destinos: el procesador lo
 *     rinde en el acto con "destino no permitido", sin ningún POST. Es una entrega RENDIDA sin filas de
 *     intento (Review Focus 4) producida por el sistema, no sembrada, y no pega contra ningún tercero.
 *   - El resto (estados, truncado, sin registro) se siembra en la base con los tiempos exactos que se piden.
 *
 * Hace 0 logins: la sesión es la del `globalSetup`. La limpieza se acota a los ids sembrados y a las cuatro
 * empresas del spec (sus entregas, intentos, webhooks, keys y hosts se borran con ellas, ver `limpiar`).
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const A = nuevaEmpresa(`E2E Entregas A ${SUFIJO}`, `e2e-entregas-a-${SUFIJO}`);
const B = nuevaEmpresa(`E2E Entregas B ${SUFIJO}`, `e2e-entregas-b-${SUFIJO}`);
const C = nuevaEmpresa(`E2E Entregas C ${SUFIJO}`, `e2e-entregas-c-${SUFIJO}`);
const D = nuevaEmpresa(`E2E Entregas D ${SUFIJO}`, `e2e-entregas-d-${SUFIJO}`);
const CENTINELA_PAYLOAD = `payload-${randomUUID()}`;

const e: Record<string, string> = {};
let intentosDeLaRendidaReal: { ms: number }[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  // El flujo real y los lotes necesitan que la API resuelva `example.com` (valida destinos con DNS real y no hay
  // salida hermética: rechaza hosts internos, y la allowlist se evalúa después). Sin red, que el fallo se NOMBRE.
  try {
    await lookup("example.com");
  } catch {
    throw new Error("SIN RED: este spec necesita resolver example.com (la API valida los destinos de webhook con DNS real). No es un fallo del producto.");
  }
  for (const x of [A, B, C, D]) sembrarEmpresa(creadas, x, 0, 0);
  const real = await crearWebhookReal(A.id, `https://example.com/e2e-${SUFIJO}`);
  const inerte = sembrarWebhook(A.id);

  // A: la rendida sin ningún registro (Review Focus 4: anterior a la migración, o la cola no la tomó). Es la que el flujo real reintenta.
  e.sinRegistro = sembrarEntrega(A.id, real, { estado: "RENDIDA", intentos: 5, haceMs: 4000, ultimoError: "HTTP 405", ultimoStatus: 405 });
  e.entregada = sembrarEntrega(A.id, inerte, {
    estado: "ENTREGADA",
    intentos: 3,
    haceMs: 600_000,
    payload: CENTINELA_PAYLOAD,
    detalle: [
      { despuesDeMs: 1200, status: 500, error: "HTTP 500" },
      { despuesDeMs: 3500, status: 500, error: "HTTP 500" },
      { despuesDeMs: 8100, status: 200, error: null },
    ],
  });
  e.pendiente = sembrarEntrega(A.id, inerte, {
    estado: "PENDIENTE",
    intentos: 2,
    haceMs: 300_000,
    detalle: [
      { despuesDeMs: 10_300, status: null, error: "The operation was aborted due to timeout" },
      { despuesDeMs: 14_000, status: 502, error: "HTTP 502" },
    ],
  });
  e.cancelada = sembrarEntrega(A.id, inerte, { estado: "CANCELADA", intentos: 0, haceMs: 900_000 });
  // 50 filas (el tope de la API), una por segundo: el hilo no puede afirmar que son todas.
  e.truncada = sembrarEntrega(A.id, inerte, {
    estado: "RENDIDA",
    intentos: 5,
    haceMs: 1_200_000,
    detalle: Array.from({ length: 50 }, (_, i) => ({ despuesDeMs: 1000 * (i + 1), status: 500, error: "HTTP 500" })),
  });

  // La reintentada a mano: el contador se reinició (2) pero las 7 filas siguen. La columna dice 7, como el dibujo.
  e.reintentada = sembrarEntrega(A.id, inerte, {
    estado: "RENDIDA",
    intentos: 2,
    haceMs: 3 * 3600_000,
    detalle: [1000, 3000, 7000, 15_000, 31_000, 7_200_000, 7_202_300].map((despuesDeMs) => ({ despuesDeMs, status: 500, error: "HTTP 500" })),
  });

  // B: de otra empresa. Nada de lo que se haga desde A puede tocarla.
  e.ajena = sembrarEntrega(B.id, sembrarWebhook(B.id), { estado: "RENDIDA", intentos: 5, haceMs: 5000, ultimoError: "sembrado", ultimoStatus: 500 });

  // C y D: webhook real, y después el destino queda fuera de su lista: reintentar las rinde en el acto, sin POST.
  const webhookC = await crearWebhookReal(C.id, `https://example.com/lote-c-${SUFIJO}`);
  restringirDestinos(C.id, "destino-permitido.example.org");
  for (const [clave, estado, haceMs] of [["c1", "RENDIDA", 4000], ["c2", "RENDIDA", 3000], ["c3", "RENDIDA", 2000], ["c4", "ENTREGADA", 1000]] as const) {
    e[clave] = sembrarEntrega(C.id, webhookC, { estado, intentos: 5, haceMs, ultimoError: "sembrado", ultimoStatus: 500 });
  }
  const webhookD = await crearWebhookReal(D.id, `https://example.com/lote-d-${SUFIJO}`);
  restringirDestinos(D.id, "destino-permitido.example.org");
  sembrarRendidasEnBloque(D.id, webhookD, 105);
});
test.afterAll(() => limpiar(creadas));

const escalar = (sql: string) => psql(sql).trim();
const URL_A = `/empresas/${A.id}/entregas`;
const fila = (page: Page, id: string) => page.locator(`li[data-entrega="${id}"]`).locator("visible=true");
const hilo = (f: Locator) => f.getByRole("img");
const etiqueta = async (f: Locator) => (await hilo(f).getAttribute("aria-label")) ?? "";
const nodos = (f: Locator) => f.locator('svg [data-nodo="intento"]');

/** La pantalla correcta de verdad: el título propio Y la navegación de filtros. El riel y "Entregas" sueltos los trae hasta un 404. */
async function abrir(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Entregas", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Filtrar por estado" })).toBeVisible();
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
const trazo = (n: Locator) => n.evaluate((el) => getComputedStyle(el).stroke);

test("la lista por defecto son las rendidas, y una sin ningún intento registrado se dibuja vacía y lo dice", async ({ page }) => {
  await abrir(page, URL_A);
  await expect(page.locator("b", { hasText: A.nombre }).locator("visible=true")).toBeVisible();
  const lista = page.getByRole("region", { name: "Entregas" });
  // Rendidas: la sin registro, la truncada y la reintentada. Ni la entregada, ni la pendiente, ni la cancelada.
  await expect(lista.getByRole("listitem")).toHaveCount(3);
  await expect(fila(page, e.sinRegistro)).toHaveCount(1);
  await expect(fila(page, e.truncada)).toHaveCount(1);
  await expect(fila(page, e.reintentada)).toHaveCount(1);
  await expect(fila(page, e.entregada)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Rendidas" })).toHaveAttribute("aria-current", "page");

  const vacia = fila(page, e.sinRegistro);
  await expect(nodos(vacia)).toHaveCount(0);
  const texto = await etiqueta(vacia);
  expect(texto).toContain("Sin intentos registrados");
  expect(texto, "dice que la entrega cuenta 5 pero no hay registro de cuándo").toContain("5 intentos");
  await expect(vacia).toContainText("sin registro de intentos");
  // La columna de la izquierda no afirma "5 intentos" donde el hilo no tiene ninguno: dice que son los contados.
  await expect(vacia).toContainText("5 contados, sin registro");
  const html = await vacia.innerHTML();
  expect(/NaN|Infinity|undefined/.test(html), "ningún NaN ni Infinity dibujado").toBe(false);
});

test("una reintentada a mano: la columna dice 7 como el dibujo (no el contador 2), con su ruptura, y la pantalla avisa que cada hilo tiene su escala", async ({ page }) => {
  await abrir(page, URL_A);
  const f = fila(page, e.reintentada);
  await expect(nodos(f)).toHaveCount(7);
  await expect(f).toContainText("7 intentos");
  await expect(f).not.toContainText("2 intentos");
  await expect(f.locator("svg [data-ruptura]")).toHaveCount(1);
  await expect(f).toContainText("1 h 59 min después");
  expect(await etiqueta(f)).toContain("Entre el intento 5 y el 6 pasaron 1 h 59 min");
  // Cada hilo tiene su propia escala: la pantalla lo dice (en el encabezado y en la nota), para que nadie compare largos entre filas.
  await expect(page.getByText("cada hilo tiene su propia escala: no se comparan largos entre filas").locator("visible=true")).toBeVisible();
  await expect(page.getByText("dos filas de igual largo pueden haber durado 31 s y 1 min 23 s").locator("visible=true")).toBeVisible();
});

test("una entrega con 50 filas (el tope de la API) no afirma que son todas", async ({ page }) => {
  await abrir(page, URL_A);
  const f = fila(page, e.truncada);
  await expect(nodos(f)).toHaveCount(50);
  expect(await etiqueta(f)).toContain("Se muestran los últimos 50 intentos; pueden faltar los más antiguos.");
  await expect(f.locator("[data-truncado]")).toHaveCount(1);
  await expect(f).toContainText("50+ intentos");
  await expect(f).toContainText("últimos 50");
});

test("los filtros por estado cambian la lista, y cada estado dice su veredicto", async ({ page }) => {
  await abrir(page, URL_A);

  await page.getByRole("link", { name: "Entregadas" }).click();
  await expect(page.getByRole("link", { name: "Entregadas" })).toHaveAttribute("aria-current", "page");
  const entregada = fila(page, e.entregada);
  await expect(entregada).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("listitem")).toHaveCount(1);
  const aria = await etiqueta(entregada);
  expect(aria).toContain("Tres intentos");
  expect(aria).toContain("Entregada en el intento 3");
  expect(aria).toContain("8,1 s");
  await expect(entregada.locator("svg [data-corte]")).toHaveCount(0);
  await expect(entregada).toContainText("entregada al 3.º intento");

  await page.getByRole("link", { name: "Pendientes" }).click();
  const pendiente = fila(page, e.pendiente);
  await expect(pendiente).toHaveCount(1);
  expect(await etiqueta(pendiente)).toContain("Sigue pendiente");
  expect(await etiqueta(pendiente)).toContain("antes: sin respuesta a tiempo; el último falló con HTTP 502");
  await expect(pendiente.locator("svg [data-futuro]")).toHaveCount(1);
  await expect(pendiente.getByRole("button", { name: "Reintentar" }), "sólo las rendidas se reintentan desde la fila").toHaveCount(0);

  await page.getByRole("link", { name: "Canceladas" }).click();
  expect(await etiqueta(fila(page, e.cancelada))).toContain("cancelada");

  await page.getByRole("link", { name: "Todas" }).click();
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("listitem")).toHaveCount(6);
  // Un hilo con nombre accesible por fila, ni uno más ni uno menos.
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("img")).toHaveCount(6);
});

test("los nodos están donde cerró cada intento (mono, tabular y con los colores del sistema)", async ({ page }) => {
  await abrir(page, `${URL_A}?estado=ENTREGADA`);
  const f = fila(page, e.entregada);
  await expect(nodos(f)).toHaveCount(3);
  const ms = await nodos(f).evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-ms"))));
  expect(ms).toEqual([1200, 3500, 8100]);
  // Posición proporcional al tiempo: la distancia entre nodos sigue a la de los tiempos, no es pareja.
  const xs = await nodos(f).evaluateAll((els) => els.map((el) => Number(el.getAttribute("x1"))));
  expect(xs[0] / xs[2]).toBeCloseTo(1200 / 8100, 3);
  expect(xs[1] / xs[2]).toBeCloseTo(3500 / 8100, 3);

  const mal = await colorDeToken(page, "--mal");
  const bien = await colorDeToken(page, "--bien");
  expect(mal).not.toBe(bien);
  expect(await trazo(nodos(f).nth(0))).toBe(mal);
  expect(await trazo(nodos(f).nth(1))).toBe(mal);
  expect(await trazo(nodos(f).nth(2))).toBe(bien);

  // Los tiempos bajo cada nodo, en la familia real de datos y con cifras alineadas.
  const marcas = f.locator('div[aria-hidden="true"] > span');
  await expect(marcas).toHaveCount(3);
  expect(await marcas.allTextContents()).toEqual(["1,2 s", "3,5 s", "8,1 s"]);
  const estilos = await marcas.evaluateAll((els) => els.map((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric })));
  expect(estilos).toHaveLength(3);
  for (const s of estilos) {
    expect(s.f.split(",")[0], "primera familia: IBM Plex Mono, no el fallback").toMatch(/plex.?mono/);
    expect(s.n).toContain("tabular-nums");
  }
  // La cuenta y el id corto, que también son cifras: misma familia y cifras alineadas.
  for (const texto of ["3 intentos", e.entregada.slice(0, 8)]) {
    const est = await f.getByText(texto).first().evaluate((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase().split(",")[0], n: getComputedStyle(el).fontVariantNumeric }));
    expect(est.f, texto).toMatch(/plex.?mono/);
    expect(est.n, texto).toContain("tabular-nums");
  }
  // Las marcas de tiempo pasan contraste: no usan el token más tenue (--hilo-3, 2,91:1 sobre la superficie).
  const colorMarca = await marcas.first().evaluate((el) => getComputedStyle(el).color);
  expect(colorMarca).toBe(await colorDeToken(page, "--apagado"));
  // Los nodos siguen siendo círculos aunque el SVG se estire: tapa redonda y trazo que no escala.
  const nodo = await nodos(f).first().evaluate((el) => ({ cap: getComputedStyle(el).strokeLinecap, ve: getComputedStyle(el).vectorEffect }));
  expect(nodo).toEqual({ cap: "round", ve: "non-scaling-stroke" });
});

test("el payload de la entrega nunca llega a la pantalla", async ({ page }) => {
  await abrir(page, `${URL_A}?estado=todas`);
  await expect(fila(page, e.entregada)).toHaveCount(1); // la pantalla correcta, con la entrega que lleva el centinela
  const html = await page.content();
  expect(html.includes(CENTINELA_PAYLOAD), "el payload en el HTML").toBe(false);
});

test("una rendida de verdad: el hilo dibuja los cinco intentos con los tiempos que quedaron en la base", async ({ page }) => {
  test.setTimeout(150_000);
  await abrir(page, URL_A);
  const antes = fila(page, e.sinRegistro);
  await antes.getByRole("button", { name: "Reintentar" }).click();
  // Éxito = vuelta a la lista con el aviso de lo que pasó.
  await expect(page.getByRole("status").filter({ hasText: "Entrega encolada" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${URL_A}\\?estado=RENDIDA&r=una$`));

  // Se encoló de verdad: el procesador la toma, falla cinco veces con su backoff y se rinde.
  await expect
    .poll(() => escalar(`SELECT estado || ':' || (SELECT count(*) FROM webhook_entrega_intentos WHERE entrega_id = '${e.sinRegistro}') FROM webhook_entregas WHERE id = '${e.sinRegistro}';`), {
      timeout: 100_000,
      intervals: [1000],
    })
    .toBe("RENDIDA:5");

  intentosDeLaRendidaReal = escalar(
    `SELECT floor(extract(epoch FROM (i.creado_en - e.creado_en)) * 1000)::bigint FROM webhook_entrega_intentos i JOIN webhook_entregas e ON e.id = i.entrega_id WHERE e.id = '${e.sinRegistro}' ORDER BY i.creado_en, i.id;`,
  )
    .split("\n")
    .map((l) => ({ ms: Number(l) }));
  expect(intentosDeLaRendidaReal).toHaveLength(5);

  await abrir(page, URL_A);
  const f = fila(page, e.sinRegistro);
  await expect(nodos(f)).toHaveCount(5);
  const dibujados = await nodos(f).evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-ms"))));
  dibujados.forEach((ms, i) => expect(Math.abs(ms - intentosDeLaRendidaReal[i].ms), `intento ${i + 1}: dibujado ${ms} ms, en la base ${intentosDeLaRendidaReal[i].ms} ms`).toBeLessThanOrEqual(2));
  // El backoff es creciente: el hilo NO es parejo.
  const saltos = dibujados.slice(1).map((ms, i) => ms - dibujados[i]);
  expect(saltos[3], "el último salto (backoff) es el más largo").toBeGreaterThan(saltos[0]);

  const texto = await etiqueta(f);
  expect(texto).toContain("Cinco intentos");
  expect(texto).toMatch(/todos fallaron con HTTP 405/);
  expect(texto).toContain("Se rindió");
  // El corte está donde cerró el último intento real: es lo que `entregado_en` (null al rendirse) nunca supo decir.
  expect(escalar(`SELECT entregado_en IS NULL FROM webhook_entregas WHERE id = '${e.sinRegistro}';`)).toBe("t");
  const corte = f.locator("svg [data-corte]");
  await expect(corte).toHaveCount(1);
  expect(Number(await corte.getAttribute("data-corte"))).toBe(dibujados[4]);
  expect(await corte.getAttribute("x1")).toBe(await nodos(f).nth(4).getAttribute("x1"));
  await expect(f).toContainText("se rindió · HTTP 405");
  expect(await trazo(corte)).toBe(await colorDeToken(page, "--mal"));
  await expect(f).toContainText("5 intentos");
  // Aviso de las cifras de la fila: el contador autoritativo coincide con los cinco registrados.
  expect(texto).not.toContain("de los");
});

test("reintentar en lote: manda los ids que la lista muestra y cuenta lo que ya no estaba rendido", async ({ page }) => {
  test.setTimeout(90_000);
  await abrir(page, `/empresas/${C.id}/entregas?estado=todas`);
  const boton = page.getByRole("button", { name: "Reintentar las 3" });
  await expect(boton).toBeVisible();
  // La entregada de la lista no cuenta: el botón dice 3, no 4.
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("listitem")).toHaveCount(4);

  // Entre que la lista se miró y se apretó el botón, alguien más la movió.
  psql(`UPDATE webhook_entregas SET estado = 'ENTREGADA' WHERE id = '${e.c3}';`);
  await boton.click();
  const aviso = page.getByRole("status").filter({ hasText: "encoladas para reintentar" });
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText("2 entregas encoladas");
  await expect(aviso).toContainText("1 ya no estaban rendidas");

  const estado = (id: string) => escalar(`SELECT estado || '|' || coalesce(ultimo_error, '') || '|' || intentos FROM webhook_entregas WHERE id = '${id}';`);
  for (const id of [e.c1, e.c2]) await expect.poll(() => estado(id), { timeout: 60_000, intervals: [500] }).toBe("RENDIDA|destino no permitido (fuera_de_allowlist)|0");
  expect(await estado(e.c3), "la que ya no estaba rendida no se tocó").toBe("ENTREGADA|sembrado|5");
  expect(await estado(e.c4), "la entregada de la lista no se tocó").toBe("ENTREGADA|sembrado|5");

  // Y las que el sistema rindió sin intentar nada se dibujan vacías, con su motivo.
  await abrir(page, `/empresas/${C.id}/entregas`);
  const f = fila(page, e.c1);
  await expect(f).toHaveCount(1);
  const texto = await etiqueta(f);
  expect(texto).toContain("Sin intentos registrados");
  expect(texto).toContain("Motivo: destino no permitido (fuera_de_allowlist)");
  expect(texto).not.toContain("cuenta");
});

test("con más de 100 rendidas el botón lo dice y manda sólo las primeras 100", async ({ page }) => {
  test.setTimeout(120_000);
  await abrir(page, `/empresas/${D.id}/entregas`);
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("listitem")).toHaveCount(100);
  await expect(page.getByText("Mostrando 1–100 de 105").locator("visible=true")).toBeVisible();
  const boton = page.getByRole("button", { name: "Reintentar las 100 de esta página (hay 105)" });
  await expect(boton).toBeVisible();
  await expect(page.getByRole("link", { name: "Siguientes →" })).toBeVisible();

  await boton.click();
  const aviso = page.getByRole("status").filter({ hasText: "encoladas para reintentar" });
  await expect(aviso).toContainText("100 entregas encoladas");

  const procesadas = () => Number(escalar(`SELECT count(*) FROM webhook_entregas WHERE tenant_id = '${D.id}' AND ultimo_error = 'destino no permitido (fuera_de_allowlist)';`));
  await expect.poll(procesadas, { timeout: 90_000, intervals: [1000] }).toBe(100);
  // Las 5 que quedaron sin mandar son las 5 más viejas (la lista va de la más nueva a la más vieja) y siguen como estaban.
  expect(Number(escalar(`SELECT count(*) FROM (SELECT ultimo_error FROM webhook_entregas WHERE tenant_id = '${D.id}' ORDER BY creado_en ASC LIMIT 5) t WHERE ultimo_error = 'sembrado';`))).toBe(5);

  // La página 2 muestra las 5 que quedaron, y su botón dice que son 5 de esta página (hay 105), no "las 105".
  await abrir(page, `/empresas/${D.id}/entregas?estado=RENDIDA&pagina=2`);
  await expect(page.getByRole("region", { name: "Entregas" }).getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("Mostrando 101–105 de 105").locator("visible=true")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar las 5 de esta página (hay 105)" })).toBeVisible();
});

/**
 * Cambia un id por otro EN EL PEDIDO que sale hacia el servidor (lo que haría quien manipula la página). Se hace
 * en la red y no tocando el DOM: React hidrata y restablece los campos controlados, así que un cambio en el DOM
 * hecho antes de que la página termine de hidratar se pierde sin avisar, y la prueba pasaría o fallaría por otra cosa.
 * Devuelve cuántos pedidos tocó: si es 0, el cambio nunca ocurrió y lo que se afirme después no prueba nada.
 */
async function cambiarIdEnElPedido(page: Page, de: string, por: string) {
  const tocados = { n: 0 };
  await page.route("**/*", async (route) => {
    const cuerpo = route.request().postData();
    if (route.request().method() === "POST" && cuerpo?.includes(de)) {
      tocados.n++;
      return route.continue({ postData: cuerpo.replaceAll(de, por) });
    }
    return route.continue();
  });
  return tocados;
}

test("un id de otra empresa da 404 con mensaje propio y no toca nada, ni en una ni en lote", async ({ page }) => {
  const estadoDe = (id: string) => escalar(`SELECT estado || '|' || coalesce(ultimo_error, '') || '|' || intentos FROM webhook_entregas WHERE id = '${id}';`);
  const rendidasDeA = () => escalar(`SELECT string_agg(id::text || ':' || estado || ':' || intentos, ',' ORDER BY id) FROM webhook_entregas WHERE tenant_id = '${A.id}';`);
  const antesA = rendidasDeA();
  expect(estadoDe(e.ajena)).toBe("RENDIDA|sembrado|5");

  // Una sola: el formulario de A manda el id de B.
  await abrir(page, URL_A);
  const f = fila(page, e.truncada);
  await expect(f.getByRole("button", { name: "Reintentar" })).toBeEnabled();
  const una = await cambiarIdEnElPedido(page, e.truncada, e.ajena);
  await f.getByRole("button", { name: "Reintentar" }).click();
  // ANTES de esperar la alerta: si el pedido nunca se tocó, el rojo tiene que decir eso y no "alerta no encontrada".
  await expect.poll(() => una.n, { message: "el pedido salió con el id cambiado" }).toBeGreaterThanOrEqual(1);
  const alerta = f.getByRole("alert");
  await expect(alerta).toBeVisible();
  expect(await alerta.innerText(), "404 con mensaje propio: ni 403 ni confirmar que existe en otra empresa").toBe("Esa entrega ya no existe en esta empresa.");
  expect(estadoDe(e.ajena), "la ajena no se movió").toBe("RENDIDA|sembrado|5");
  expect(rendidasDeA(), "nada de A se movió").toBe(antesA);
  await page.unroute("**/*");

  // En lote: un solo id ajeno entre los de la lista y no se reintenta NINGUNA.
  await abrir(page, URL_A);
  const boton = page.getByRole("button", { name: /^Reintentar las/ });
  await expect(boton).toBeEnabled();
  const lote = await cambiarIdEnElPedido(page, e.sinRegistro, e.ajena);
  await boton.click();
  await expect.poll(() => lote.n, { message: "el pedido del lote salió con el id cambiado" }).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole("alert").filter({ hasText: "no se reintentó ninguna" })).toBeVisible();
  expect(estadoDe(e.ajena)).toBe("RENDIDA|sembrado|5");
  expect(rendidasDeA(), "ninguna entrega de A se movió").toBe(antesA);
  await page.unroute("**/*");
});

test("una empresa que no existe da 404, no una lista vacía", async ({ page }) => {
  await page.goto(`/empresas/${randomUUID()}/entregas`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Entregas", level: 1 })).toHaveCount(0);
});
