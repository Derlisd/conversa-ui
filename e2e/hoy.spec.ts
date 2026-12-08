import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { limpiar, nuevaEmpresa, sembrarEmpresa, sembrarEntregaRendida } from "./semilla.ts";
import { alertasDeHoy } from "./alertas-hoy.ts";

/**
 * La pantalla "Hoy" contra la API y la base de verdad (Task 8).
 *
 * Siembra TRES empresas propias directamente en la base (no hay endpoint para
 * crear mensajes ni entregas) y verifica lo que la tesis del diseño promete: los
 * problemas aparecen arriba, **con su botón**, y el botón lleva adonde dice.
 *
 *   A — 43 de 50 mensajes (86%), 1 fallado    -> alerta media "Ampliar techo" Y alerta de canal (dos alertas, una empresa)
 *   B — una entrega RENDIDA hoy                -> alerta alta  "Ver webhooks"
 *   C — techo 0 (ILIMITADO) con 3 mensajes     -> NINGUNA alerta, dice "sin techo"
 *   H — 3 entregas RENDIDAS hace 7 días, NINGUNA hoy -> la alerta SIGUE (el caso que antes vencía a las 24 h)
 *   D — un mensaje FALLIDO hoy en su canal     -> alerta alta "Ver canales" y chip roto
 *
 * C es el Review Focus 3 de punta a punta: leer el 0 al revés la pintaría de rojo.
 *
 * Limpieza **acotada**: los ids de las empresas que ESTE spec crea van en un
 * array y es lo único que se borra, por esos ids. Nunca un patrón por nombre o
 * por slug, nunca algo que pueda alcanzar datos ajenos.
 *
 * Hace 0 logins: la sesión es la del `globalSetup`.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];

const empresa = (clave: string) =>
  nuevaEmpresa(`E2E Hoy ${clave} ${SUFIJO}`, `e2e-hoy-${clave.toLowerCase()}-${SUFIJO}`);
const A = empresa("Techo");
const B = empresa("Entregas");
const C = empresa("Ilimitada");
const D = empresa("Canal");
const H = empresa("Vieja");

test.beforeAll(() => {
  sembrarEmpresa(creadas, A, 50, 43, 1); // 43 en total, uno fallado: techo Y canal, dos alertas de UNA empresa
  sembrarEmpresa(creadas, B, 0, 0);
  sembrarEntregaRendida(B.id);
  sembrarEmpresa(creadas, C, 0, 3);
  sembrarEmpresa(creadas, D, 0, 1, 1);
  sembrarEmpresa(creadas, H, 0, 0);
  sembrarEntregaRendida(H.id, 3, 7);
});
test.afterAll(() => limpiar(creadas));

/** El stream tiene que TERMINAR antes de afirmar nada: el título viaja en el primer trozo y el error llega después. */
async function abrirHoy(page: import("@playwright/test").Page) {
  // «Hoy» pagina en el servidor: se busca por el sufijo de ESTE spec para ver exactamente las empresas que sembró.
  await page.goto(`/hoy?q=${SUFIJO}`);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
}

test("el techo al 86% avisa, con su botón, y el botón navega a donde dice", async ({ page }) => {
  await abrirHoy(page);
  const alerta = alertasDeHoy(page).filter({ hasText: A.nombre }).filter({ hasText: "techo mensual" });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("consumió el 86% de su techo mensual");
  await expect(alerta).toContainText("43 de 50");
  const boton = alerta.getByRole("link", { name: "Ampliar techo" });
  await expect(boton).toHaveAttribute("href", `/consumo?empresa=${A.id}`);
  await boton.click();
  await expect(page).toHaveURL(new RegExp(`/consumo\\?empresa=${A.id}$`));
});

test("una entrega rendida avisa, con su botón, y el botón navega a donde dice", async ({ page }) => {
  await abrirHoy(page);
  const alerta = alertasDeHoy(page).filter({ hasText: B.nombre });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("1 entrega sin resolver, 1 se rindió hoy");
  const boton = alerta.getByRole("link", { name: "Ver webhooks" });
  await expect(boton).toHaveAttribute("href", `/empresas/${B.id}/webhooks`);
  await boton.click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${B.id}/webhooks$`));
});

test("entregas rendidas hace una semana, ninguna hoy: la alerta SIGUE y dice las dos cifras", async ({ page }) => {
  await abrirHoy(page);
  const alerta = alertasDeHoy(page).filter({ hasText: H.nombre });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("3 entregas sin resolver, ninguna nueva hoy");
  await expect(alerta.getByRole("link", { name: "Ver webhooks" })).toHaveAttribute("href", `/empresas/${H.id}/webhooks`);
  // Y el encabezado no dice "ninguna necesita que hagas algo" con el problema todavía ahí.
  expect(await page.locator("h1 + p").innerText()).not.toContain("Ninguna necesita");
});

test("un canal con un mensaje fallido hoy avisa, con su botón, y su chip se dibuja roto", async ({ page }) => {
  await abrirHoy(page);
  // Acotado a LA alerta que este test prueba (la del canal que falla), no a "todas las de esta empresa": la sonda corre cada
  // 5 minutos y marca `FALLA_INTERNA` cualquier canal sembrado (su credencial es de mentira), y eso es una segunda alerta,
  // legítima, con el mismo botón "Ver canales". Contar todas hacía que este test dependiera de si la sonda pasó entre la
  // siembra y la aserción: falló así, con "Expected: 1 / Received: 2". Ver la deuda 35.
  const alerta = alertasDeHoy(page).filter({ hasText: D.nombre }).filter({ hasText: "está fallando" });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("Un canal de");
  const boton = alerta.getByRole("link", { name: "Ver canales" });
  await expect(boton).toHaveAttribute("href", `/empresas/${D.id}/canales`);
  await boton.click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${D.id}/canales$`));
});

test("el chip de un canal fallando está roto y lo dice sin depender del color", async ({ page }) => {
  await abrirHoy(page);
  const chip = page.getByRole("row").filter({ hasText: D.nombre }).locator("span[title*='fallando']");
  await expect(chip).toHaveCount(1);
  await expect(chip).toContainText("(fallando");
  await expect(chip).toContainText("! WA");
  // y el de una empresa sin canal fallando no lo está
  await expect(page.getByRole("row").filter({ hasText: C.nombre }).locator("span[title*='fallando']")).toHaveCount(0);
});

test("el encabezado cuenta empresas, y las que necesitan algo van primero en la tabla", async ({ page }) => {
  await abrirHoy(page);
  const sub = await page.locator("h1 + p").innerText();
  const m = /^(.+) empresas? conectadas?\. ([^.]+) (?:necesita|necesitan) que hagas algo\.(?: El servicio también necesita que hagas algo\.)?$/.exec(sub);
  expect(m, `encabezado inesperado: ${sub}`).not.toBeNull();
  const numero = (t: string) => ({ Una: 1, Dos: 2, Tres: 3, Cuatro: 4, Cinco: 5, Seis: 6, Siete: 7, Ocho: 8, Nueve: 9, Diez: 10 })[t] ?? Number(t);
  // Lo que dice el encabezado se cruza con lo que hay en pantalla: empresas = filas de la tabla;
  // "necesitan algo" = empresas DISTINTAS en las alertas (una empresa con dos alertas cuenta una vez), no alertas.
  const hrefs = await page.getByRole("list", { name: "Necesita tu atención" }).getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  // El grupo "El servicio" (la sonda) no es una empresa: su botón no lleva id y no cuenta en el encabezado.
  const distintas = new Set(hrefs.map((h) => /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(h)?.[0]).filter((id) => id !== undefined));
  expect(numero(m![1])).toBe((await page.getByRole("row").count()) - 1);
  expect(numero(m![2])).toBe(distintas.size);

  const filas = await page.getByRole("row").allInnerTexts();
  const indice = (nombre: string) => filas.findIndex((t) => t.includes(nombre));
  for (const e of [A, B, D, H]) expect(indice(e.nombre), `${e.nombre} debería estar en la tabla`).toBeGreaterThan(0);
  expect(Math.max(indice(A.nombre), indice(B.nombre), indice(D.nombre), indice(H.nombre))).toBeLessThan(indice(C.nombre));
  expect(hrefs.length).toBeGreaterThanOrEqual(4);
  const titulos = await alertasDeHoy(page).allInnerTexts();
  const iEntregas = titulos.findIndex((t) => t.includes(B.nombre));
  const iTecho = titulos.findIndex((t) => t.includes(A.nombre) && t.includes("techo mensual"));
  expect(iEntregas, "la alerta de entregas (alta) no apareció").toBeGreaterThanOrEqual(0);
  expect(iTecho, "la alerta de techo (media) no apareció").toBeGreaterThanOrEqual(0);
  expect(iEntregas).toBeLessThan(iTecho);
});

test("una empresa con techo 0 es ilimitada: sin alerta de techo y la barra dice 'sin techo' (Review Focus 3)", async ({ page }) => {
  await abrirHoy(page);
  // Lo que este test prueba es que el 0 NO se lea como un techo real: eso se vería como una alerta de techo sobre C. Se afirma
  // sobre esa alerta y no sobre "ninguna alerta de C", porque la sonda le agrega a cualquier empresa sembrada una alerta de
  // canal que no tiene nada que ver con el techo, y hacerlo dependía de si la sonda pasó a tiempo (deuda 35).
  await expect(alertasDeHoy(page).filter({ hasText: C.nombre }).filter({ hasText: "techo mensual" })).toHaveCount(0);
  const fila = page.getByRole("row").filter({ hasText: C.nombre });
  await expect(fila).toContainText("sin techo");
  await expect(fila.getByRole("meter")).toHaveCount(0);
  // Sobre los NÚMEROS, no sobre el texto: ninguna barra de la página puede tener un valor roto.
  const valores = await page.getByRole("meter").evaluateAll((els) => els.map((e) => Number(e.getAttribute("aria-valuenow"))));
  expect(valores.length).toBeGreaterThan(0); // al menos la de A
  for (const v of valores) {
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  }
});

test("la tabla alinea las cifras: tabular-nums y mono en RUC, cifras y fechas (§7)", async ({ page }) => {
  await abrirHoy(page);
  const fila = page.getByRole("row").filter({ hasText: A.nombre });
  const celdas = fila.getByRole("cell");
  // La alineación y los dígitos tabulares son de la celda (DataTable); la fuente de datos, del valor que lleva adentro.
  const estilo = (i: number) =>
    celdas.nth(i).evaluate((el) => {
      const s = getComputedStyle(el);
      const valor = getComputedStyle(el.querySelector("span") ?? el);
      return { numeros: s.fontVariantNumeric, fuente: valor.fontFamily, alineado: s.textAlign };
    });
  for (const i of [2, 4]) {
    const e = await estilo(i);
    expect(e.numeros).toContain("tabular-nums");
    expect(e.alineado).toBe("right");
    expect(e.fuente.toLowerCase()).toContain("plex");
  }
  expect((await estilo(5)).fuente.toLowerCase()).toContain("plex"); // la fecha de alta
  const ruc = await fila.getByText("RUC 80000001-9").evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase());
  expect(ruc).toContain("plex");
});

test("sin JavaScript el lienzo no queda en blanco: dice por qué (Ruling P2-H)", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false, storageState: "e2e/.auth/operador.json" });
  try {
    const pagina = await contexto.newPage();
    await pagina.goto(`${baseURL}/hoy`);
    const lienzo = pagina.getByRole("main");
    // `locator`, no `getByText`: el <noscript> se renderiza y se ve, pero getByText no lo encuentra.
    await expect(lienzo.locator("noscript p")).toBeVisible();
    await expect(lienzo.locator("noscript p")).toContainText("necesita JavaScript");
    // El "Cargando…" sería mentira (nunca va a terminar): el <noscript> lo esconde.
    // Se agregó `toHaveCount(1)`: `toBeHidden()` también se cumple con CERO elementos, así que borrar el <p> "Cargando…" dejaba este
    // test verde por ausencia. No cambia qué se prueba (el "Cargando…" existe y está escondido); le devuelve la capacidad de fallar.
    await expect(lienzo.locator("p", { hasText: "Cargando…" })).toHaveCount(1);
    await expect(lienzo.locator("p", { hasText: "Cargando…" })).toBeHidden();
  } finally {
    await contexto.close();
  }
});
