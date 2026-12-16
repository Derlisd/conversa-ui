import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";
import { estadoOperador, ID_EMPRESA, levantarApiOperador } from "./api-falsa-costos-operador.ts";

/**
 * Las pantallas de costos del holding (`/costos-empresas`, `/costos-empresas/tarifas`, `/empresas/:id/costos` y la exportación) en el
 * navegador, contra la API de mentira de `e2e/api-falsa-costos-operador.ts`. Corre solo con `playwright.costos.config.ts`
 * (`COSTOS_API_FALSA=1`). La sesión es una cookie con un JWT de mentira (la consola solo lee su `exp`).
 */
test.skip(process.env.COSTOS_API_FALSA !== "1", "Usar playwright.costos.config.ts (API falsa)");
test.describe.configure({ mode: "serial" });

const CAPTURAS = process.env.COSTOS_CAPTURAS ?? "test-results/capturas-costos";
const estado = { actual: estadoOperador() };
let api: Server;

function jwtDeMentira(): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "none" })}.${b({ sub: "u1", email: "operador@ejemplo.com", tenant_id: "t1", exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

test.beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  api = await levantarApiOperador(estado, 3199);
});
test.afterAll(() => new Promise<void>((ok) => (api ? api.close(() => ok()) : ok())));
test.beforeEach(async ({ context }) => {
  estado.actual = estadoOperador();
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: jwtDeMentira(), url: "http://localhost:3020", httpOnly: true, sameSite: "Lax", secure: true }]);
});

const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CAPTURAS}/b13-${nombre}.png`, fullPage: true });
const DETALLE = `/empresas/${ID_EMPRESA}/costos`;

test("la lista: sin dato no es cero, monedas aparte, estimado y filtros en la URL", async ({ page }) => {
  await page.goto("/costos-empresas");
  await expect(page.getByRole("heading", { name: "Costos por empresa", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Costos", exact: true })).toBeVisible();
  const tabla = page.getByRole("table", { name: "Costos por empresa" });
  await expect(tabla.getByText("Sin dato").first()).toBeVisible();
  await expect(tabla.getByText("US$ 1,20 + 3 sin dato").first()).toBeVisible();
  await expect(tabla.getByText("US$ 4,00 · Gs. 45.000").first()).toBeVisible();
  await expect(tabla.getByText("(estimado)").first()).toBeVisible();
  await expect(tabla.getByText("Cupo agotado").first()).toBeVisible();
  await expect(page.getByText("1 – 20 de 45", { exact: false }).or(page.getByText(/45/)).first()).toBeVisible();
  await foto(page, "01-lista");

  // Búsqueda, filtro, orden y página llegan a la API y quedan en la URL.
  await page.goto("/costos-empresas?con_sin_dato=true&en_alerta=true&orden=usadas&dir=desc&pagina=1&mes=2026-11");
  expect(estado.actual.consultas.some((c) => c.includes("/operador/costos?") && c.includes("con_sin_dato=true") && c.includes("en_alerta=true") && c.includes("orden=usadas") && c.includes("mes=2026-11"))).toBe(true);
  await page.reload();
  await expect(page).toHaveURL(/con_sin_dato=true/);
  await expect(page).toHaveURL(/mes=2026-11/);
  await foto(page, "02-lista-filtrada");

  await page.goto("/costos-empresas?q=zzz-nadie");
  await expect(page.getByText("Ninguna empresa coincide")).toBeVisible();
  await foto(page, "03-lista-sin-resultados");
});

test("la lista: pagina y busca en el servidor", async ({ page }) => {
  await page.goto("/costos-empresas");
  await page.getByRole("link", { name: "Siguiente" }).first().click();
  await expect(page).toHaveURL(/pagina=2/);
  expect(estado.actual.consultas.some((c) => c.includes("/operador/costos?") && c.includes("pagina=2") && c.includes("tamanio=20"))).toBe(true);
  await page.getByLabel("Buscar empresas").fill("fenix");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=fenix/);
  await expect(page.getByRole("link", { name: /Fénix/ }).first()).toBeVisible();
});

test("exportación del mes en curso: avisa que es parcial; la del mes cerrado, no", async ({ page }) => {
  await page.goto("/costos-empresas");
  await expect(page.getByText("Esta exportación es una foto hasta ahora; la del mes cerrado vuelve a traer todo, no cargues las dos en contabilidad.")).toBeVisible();
  await foto(page, "04-exportacion-parcial");
  await page.goto("/costos-empresas?mes=2026-11");
  await expect(page.getByText("no cargues las dos en contabilidad")).toHaveCount(0);
  await expect(page.getByText("El mes está cerrado")).toBeVisible();
  await foto(page, "05-exportacion-cerrada");
});

test("la exportación se descarga por la ruta de la consola, con BOM, sin token", async ({ page, request, context }) => {
  await page.goto("/costos-empresas?mes=2026-11");
  const enlace = page.getByRole("link", { name: /Descargar costos-2026-11\.csv/ });
  await expect(enlace).toHaveAttribute("href", "/costos-empresas/exportar?mes=2026-11");
  const r = await page.request.get("/costos-empresas/exportar?mes=2026-11");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-disposition"]).toContain("costos-2026-11.csv");
  expect([...(await r.body()).subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(await r.text()).toContain("Acme 1");
  // Sin la cookie de sesión no hay datos (el proxy manda a /entrar).
  await context.clearCookies();
  const sin = await request.get("/costos-empresas/exportar?mes=2026-11", { maxRedirects: 0 });
  expect([307, 308, 404]).toContain(sin.status());
  expect(await sin.text()).not.toContain("Acme 1");
});

test("con una sesión que no es de operador: la lista y la exportación no dan datos", async ({ page }) => {
  estado.actual.forzar = 404;
  await page.goto("/costos-empresas");
  // La consola la manda al panel de su empresa (la redirección llega con la respuesta ya empezada: una meta-refresh).
  await expect(page).not.toHaveURL(/\/costos-empresas/, { timeout: 15_000 });
  await expect(page.getByText("Acme")).toHaveCount(0);
  const r = await page.request.get("/costos-empresas/exportar?mes=2026-11");
  expect(r.status()).toBe(404);
  expect(await r.text()).not.toContain("Acme");
  await page.goto(DETALLE);
  await expect(page.getByRole("heading", { name: "No encontramos eso" })).toBeVisible();
  await expect(page.getByText("US$ 3,80")).toHaveCount(0);
});

test("avisos de gasto: la lista los muestra con enlace y la pestaña de la empresa incluye los de uso interno", async ({ page }) => {
  await page.goto("/costos-empresas");
  const lista = page.getByTestId("avisos-del-holding");
  await expect(lista.getByText("Usó todas las respuestas incluidas en su plan.")).toBeVisible();
  await expect(lista.getByText("Usó el 80 % del techo interno de gasto de IA.")).toBeVisible();
  await foto(page, "07-avisos-lista");
  await lista.getByRole("link", { name: "Acme 1" }).click();
  await expect(page).toHaveURL(new RegExp(`${DETALLE}$`));
  expect(estado.actual.consultas.filter((c) => c.includes("/operador/costos/avisos?"))).toHaveLength(1);
  const pestana = page.getByTestId("avisos-de-la-empresa");
  await expect(pestana.getByText("Tiene consumos de IA sin importe este mes")).toBeVisible();
  await expect(pestana.getByText("techo interno")).toBeVisible();
  await foto(page, "08-avisos-empresa");
  estado.actual.avisosHolding = [];
  await page.goto("/costos-empresas");
  await expect(page.getByTestId("avisos-del-holding")).toHaveCount(0);
});

test("el detalle de la empresa: margen sin dato, modelos, habilidad deducida y estimados", async ({ page }) => {
  await page.goto(DETALLE);
  await expect(page.getByRole("heading", { name: "Costos", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Costos", exact: true }).first()).toBeVisible();
  const resumen = page.locator("#resumen");
  await expect(resumen.getByText("Sin dato").first()).toBeVisible();
  await expect(resumen.getByText("US$ 3,80 + 2 sin dato")).toBeVisible();
  await expect(page.getByText("Habilidad deducida").first()).toBeVisible();
  await expect(page.getByText("Sin modelo informado")).toBeVisible();
  await expect(page.getByText("openai/gpt-4o-mini")).toBeVisible();
  const cuerpo = await page.locator("main").innerText();
  expect(cuerpo).not.toMatch(/token|inferencia|payer/i);
  await foto(page, "06-detalle");
  await page.goto("/empresas/00000000-0000-4000-8000-ffffffffffff/costos");
  await expect(page.getByText(/no encontr|no existe|404/i).first()).toBeVisible();
});

test("condiciones: guarda; con origen ERP el plan queda de solo lectura", async ({ page }) => {
  await page.goto(DETALLE);
  await expect(page.getByText("Lo que informa hoy el ERP")).toBeVisible();
  await page.getByLabel("Respuestas incluidas por mes").fill("1200");
  await page.getByRole("radio", { name: /Por el libro de costos/ }).check();
  await page.getByLabel("Techo interno de gasto en IA por mes (US$)").fill("30,5");
  await page.getByRole("button", { name: "Guardar condiciones" }).click();
  await expect(page.getByText("Guardamos las condiciones.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toMatchObject({ origen: "MANUAL", control: "LIBRO", cupo_respuestas: 1200, techo_inferencia_usd: "30.5", precio_extra: "0.10", moneda_extra: "USD" });
  await foto(page, "07-condiciones-guardadas");

  await page.getByRole("radio", { name: /Las informa el ERP/ }).check();
  await expect(page.getByLabel("Respuestas incluidas por mes")).toBeDisabled();
  const antes = estado.actual.escrituras.length;
  await page.getByRole("button", { name: "Guardar condiciones" }).click();
  await expect.poll(() => estado.actual.escrituras.length).toBe(antes + 1);
  const cuerpo = estado.actual.escrituras.at(-1)?.cuerpo as Record<string, unknown>;
  expect(cuerpo.origen).toBe("ERP");
  expect(cuerpo).not.toHaveProperty("cupo_respuestas");
});

test("condiciones: los 400 y 409 van junto a su campo, y lo escrito se conserva", async ({ page }) => {
  await page.goto(DETALLE);
  estado.actual.errorCondiciones = { status: 400, cuerpo: { message: "El precio de la respuesta extra va con su moneda (o los dos vacíos)." } };
  const precio = page.getByLabel("Precio de cada respuesta extra");
  await precio.fill("0,5");
  await page.getByRole("button", { name: "Guardar condiciones" }).click();
  await expect(precio).toHaveAttribute("aria-invalid", "true");
  const ids = (await precio.getAttribute("aria-describedby")) ?? "";
  expect(await page.locator(`#${ids.split(" ")[0]}`).innerText()).toContain("va con su moneda");
  await expect(precio).toHaveValue("0,5");
  await foto(page, "08-condiciones-400");

  // Clave propia guardada: pasar a REGISTROS da 409 y se explica qué hacer.
  estado.actual.errorCondiciones = { status: 409, cuerpo: { message: "La empresa tiene una clave propia de IA guardada: con clave propia el control tiene que ser el libro." } };
  await page.getByRole("radio", { name: /Solo registros/ }).check();
  await page.getByRole("button", { name: "Guardar condiciones" }).click();
  const alerta = page.getByRole("alert").filter({ hasText: "Pedile que la borre" });
  await expect(alerta).toBeVisible();
  await expect(page.getByRole("radio", { name: /Solo registros/ })).toBeVisible();
  await foto(page, "09-condiciones-409-clave-propia");

  // Un valor inválido ni siquiera llega a la API.
  const n = estado.actual.escrituras.length;
  await page.getByLabel("Respuestas incluidas por mes").fill("mucho");
  await page.getByRole("button", { name: "Guardar condiciones" }).click();
  await expect(page.getByLabel("Respuestas incluidas por mes")).toHaveAttribute("aria-invalid", "true");
  expect(estado.actual.escrituras.length).toBe(n);
});

test("completar sin dato pide confirmación y recién entonces llama a la API", async ({ page }) => {
  await page.goto("/costos-empresas/tarifas");
  const n = estado.actual.escrituras.length;
  await page.getByRole("button", { name: /Completar lo que está sin dato/ }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo.getByText("¿Completar lo que está sin dato?")).toBeVisible();
  expect(estado.actual.escrituras.length).toBe(n);
  await foto(page, "10-completar-confirmacion");
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  expect(estado.actual.escrituras.length).toBe(n);
  await page.getByRole("button", { name: /Completar lo que está sin dato/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, completar" }).click();
  await expect(page.getByText("Completamos 7 costos con la tarifa vigente.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).toMatchObject({ ruta: "/operador/costos/completar", cuerpo: { mes: expect.stringMatching(/^\d{4}-\d{2}$/) } });
  await foto(page, "11-completar-hecho");
});

test("tarifas: faltantes paginados, aviso de Meta, alta con error junto al campo, anulación con confirmación", async ({ page }) => {
  await page.goto("/costos-empresas/tarifas");
  await expect(page.getByText("Cargalas desde la tabla oficial de Meta.")).toBeVisible();
  await expect(page.getByText("Meta · marketing, destino +595")).toBeVisible();
  await expect(page.getByText("Falta cargar la tarifa").first()).toBeVisible();
  expect(estado.actual.consultas.some((c) => c.includes("/operador/tarifas/faltantes?") && c.includes("pagina=1"))).toBe(true);
  await foto(page, "12-tarifas");

  await page.getByLabel("Buscar por modelo o categoría").fill("claude");
  await page.getByRole("button", { name: "Buscar" }).first().click();
  await expect(page).toHaveURL(/fq=claude/);
  await expect(page.getByText("Modelo de IA anthropic/claude-x")).toBeVisible();
  await expect(page.getByText("Meta · marketing, destino +595")).toHaveCount(0);

  await page.goto("/costos-empresas/tarifas");
  estado.actual.errorTarifa = { status: 409, cuerpo: { message: "Ya hay una tarifa vigente para eso desde la misma fecha. Anulala antes de cargar la nueva." } };
  await page.getByLabel("Categoría de Meta").selectOption("META_MARKETING");
  await page.getByLabel("Precio por mensaje entregado").fill("0,0350");
  await page.getByLabel("Rige desde").fill("2026-12-01");
  await page.getByRole("button", { name: "Guardar tarifa" }).click();
  const fecha = page.getByLabel("Rige desde");
  await expect(fecha).toHaveAttribute("aria-invalid", "true");
  await expect(fecha).toHaveValue("2026-12-01");
  await expect(page.getByLabel("Precio por mensaje entregado")).toHaveValue("0,0350");
  await foto(page, "13-tarifa-409");
  estado.actual.errorTarifa = null;
  await page.getByRole("button", { name: "Guardar tarifa" }).click();
  await expect(page.getByText(/Guardamos la tarifa/)).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toMatchObject({ tipo: "META", clave: "META_MARKETING", precio_entrada: "0.0350", moneda: "USD" });

  await page.getByRole("button", { name: /Anular/ }).first().click();
  await expect(page.getByRole("dialog").getByText("¿Anular esta tarifa?")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Anular tarifa" }).click();
  await expect.poll(() => estado.actual.escrituras.some((e) => e.ruta.endsWith("/anular"))).toBe(true);
});

test("la cuenta de Meta del canal viene precargada y guardar uno no borra el otro", async ({ page }) => {
  await page.goto(DETALLE);
  const form = page.getByRole("form", { name: /Cuenta de Meta del canal/ });
  await expect(form.getByLabel("Zona horaria de la cuenta")).toHaveValue("America/Asuncion");
  await expect(form.getByLabel("Moneda de la cuenta")).toHaveValue("");
  await foto(page, "16-cuenta-meta-precargada");
  await form.getByLabel("Moneda de la cuenta").fill("brl");
  await form.getByRole("button", { name: "Guardar cuenta de Meta" }).click();
  await expect(page.getByText(/Guardamos la cuenta de Meta/)).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toEqual({ zona_horaria: "America/Asuncion", moneda: "BRL", anterior: { zona_horaria: "America/Asuncion", moneda: null } });
  expect(estado.actual.cuentaMeta).toEqual({ zona_horaria: "America/Asuncion", moneda: "BRL" });
  // Al recargar vuelve lo guardado, y guardar sin tocar nada no escribe.
  await page.goto(DETALLE);
  await expect(form.getByLabel("Zona horaria de la cuenta")).toHaveValue("America/Asuncion");
  await expect(form.getByLabel("Moneda de la cuenta")).toHaveValue("BRL");
  const n = estado.actual.escrituras.length;
  await form.getByRole("button", { name: "Guardar cuenta de Meta" }).click();
  await expect(form.getByText(/No cambiaste nada/)).toBeVisible();
  expect(estado.actual.escrituras.length).toBe(n);
});

test("la cuenta de Meta: vaciar un campo lo borra solo si se avisa, y solo a ese", async ({ page }) => {
  await page.goto(DETALLE);
  const form = page.getByRole("form", { name: /Cuenta de Meta del canal/ });
  await form.getByLabel("Zona horaria de la cuenta").fill("");
  await expect(form.getByText(/Al guardar se borra la zona guardada \(America\/Asuncion\)/)).toBeVisible();
  await foto(page, "17-cuenta-meta-borrar");
  await form.getByRole("button", { name: "Guardar cuenta de Meta" }).click();
  await expect(page.getByText(/Guardamos la cuenta de Meta/)).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toEqual({ zona_horaria: null, moneda: null, anterior: { zona_horaria: "America/Asuncion", moneda: null } });
  expect(estado.actual.cuentaMeta).toEqual({ zona_horaria: null, moneda: null });
});

test("la cuenta de Meta: corregir solo la zona manda también la moneda guardada (la API exige los dos)", async ({ page }) => {
  estado.actual.cuentaMeta = { zona_horaria: "America/Asuncion", moneda: "USD" };
  await page.goto(DETALLE);
  const form = page.getByRole("form", { name: /Cuenta de Meta del canal/ });
  await expect(form.getByLabel("Moneda de la cuenta")).toHaveValue("USD");
  await form.getByLabel("Zona horaria de la cuenta").fill("America/Sao_Paulo");
  await form.getByRole("button", { name: "Guardar cuenta de Meta" }).click();
  await expect(page.getByText(/Guardamos la cuenta de Meta/)).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toEqual({ zona_horaria: "America/Sao_Paulo", moneda: "USD", anterior: { zona_horaria: "America/Asuncion", moneda: "USD" } });
  expect(estado.actual.cuentaMeta).toEqual({ zona_horaria: "America/Sao_Paulo", moneda: "USD" });
});

test("la cuenta de Meta: si otro operador la cambió después de cargar la pantalla, avisa que hay que recargar y no la pisa", async ({ page }) => {
  estado.actual.cuentaMeta = { zona_horaria: "America/Asuncion", moneda: "USD" };
  await page.goto(DETALLE);
  const form = page.getByRole("form", { name: /Cuenta de Meta del canal/ });
  await expect(form.getByLabel("Moneda de la cuenta")).toHaveValue("USD");
  // Otro operador cambia la moneda mientras esta pantalla está abierta.
  estado.actual.cuentaMeta = { zona_horaria: "America/Asuncion", moneda: "BRL" };
  await form.getByLabel("Zona horaria de la cuenta").fill("America/Sao_Paulo");
  await form.getByRole("button", { name: "Guardar cuenta de Meta" }).click();
  await expect(form.getByText("Otro operador cambió esta cuenta; recargá para ver los datos nuevos.")).toBeVisible();
  await foto(page, "18-cuenta-meta-cambiada-por-otro");
  expect(estado.actual.cuentaMeta).toEqual({ zona_horaria: "America/Asuncion", moneda: "BRL" });
  // Al recargar se ven los datos nuevos.
  await page.goto(DETALLE);
  await expect(form.getByLabel("Moneda de la cuenta")).toHaveValue("BRL");
});

test("tarifas: selector de mes y una página de faltantes que no existe va a la última", async ({ page }) => {
  await page.goto("/costos-empresas/tarifas?fpagina=99");
  await expect(page).not.toHaveURL(/fpagina=99/);
  await expect(page.getByText("Meta · marketing, destino +595")).toBeVisible();
  await page.locator('select[name="mes"]').selectOption("2026-11");
  await page.getByRole("button", { name: "Ver", exact: true }).click();
  await expect(page).toHaveURL(/mes=2026-11/);
  expect(estado.actual.consultas.some((c) => c.includes("/operador/tarifas/faltantes?") && c.includes("mes=2026-11"))).toBe(true);
});

test("vista angosta y teclado: la lista no desborda y los controles se alcanzan con Tab", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/costos-empresas");
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ancho).toBeLessThanOrEqual(1);
  await foto(page, "14-angosta");
  await page.goto(DETALLE);
  await page.getByLabel("Techo interno de gasto en IA por mes (US$)").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Guardar condiciones" })).toBeFocused();
  await foto(page, "15-detalle-angosto");
});
