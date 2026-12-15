import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";
import { estadoLleno, estadoVacio, levantarApiFalsa, type EstadoFalso } from "./api-falsa-costos.ts";

/**
 * La pantalla `/costos` en el navegador, contra la API de mentira de `e2e/api-falsa-costos.ts` (la API real de costos se prueba en
 * conversa, `test/panel-costos.e2e-spec.ts`). Corre solo con `playwright.costos.config.ts` (`COSTOS_API_FALSA=1`), que apunta el
 * `next dev` a la API falsa. La sesión es una cookie con un JWT de mentira (la consola solo lee su `exp`; la API falsa no lo mira).
 */
test.skip(process.env.COSTOS_API_FALSA !== "1", "Usar playwright.costos.config.ts (API falsa)");
test.describe.configure({ mode: "serial" });

const CAPTURAS = process.env.COSTOS_CAPTURAS ?? "test-results/capturas-costos";
const CLAVE = "sk-or-v1-clave-inventada-9f8e7d6c5b4a";
const estado = { actual: estadoLleno() };
let api: Server;

function jwtDeMentira(): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "none" })}.${b({ sub: "u1", email: "admin@ejemplo.com", tenant_id: "t1", exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

test.beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  api = await levantarApiFalsa(estado, 3199);
});
test.afterAll(() => new Promise<void>((ok) => api ? api.close(() => ok()) : ok()));
test.beforeEach(async ({ context }) => {
  estado.actual = estadoLleno();
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: jwtDeMentira(), url: "http://localhost:3020", httpOnly: true, sameSite: "Lax", secure: true }]);
});

const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true });
const poner = (e: EstadoFalso) => (estado.actual = e);

test("sin avisos vigentes no hay avisos en pantalla", async ({ page }) => {
  estado.actual.avisos = [];
  await page.goto("/costos");
  await expect(page.getByRole("heading", { name: "Costos", level: 1 })).toBeVisible();
  await expect(page.getByTestId("avisos-de-gasto")).toHaveCount(0);
});

test("con datos: orden de secciones, sin dato nunca como cero, y estado de cada tarjeta", async ({ page }) => {
  await page.goto("/costos");
  await expect(page.getByRole("heading", { name: "Costos", level: 1 })).toBeVisible();
  const titulos = await page.getByRole("heading", { level: 2 }).allTextContents();
  expect(titulos).toEqual(["Respuestas incluidas en tu plan", "Cuánto debés y a quién", "Por habilidad del asistente", "Conversaciones", "Topes de gasto", "Clave propia de IA"]);
  await expect(page.getByText("862", { exact: true })).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuetext", "86%");
  await expect(page.getByText("US$ 1,20 + 3 sin dato").first()).toBeVisible();
  await expect(page.getByText("Sin dato", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Incluido en tu plan").first()).toBeVisible();
  // Avisos de gasto: uno por tipo, sin repetir (el resumen ya no pinta los suyos).
  await expect(page.getByText("Ya usaste el 80 % de las respuestas incluidas")).toHaveCount(1);
  await expect(page.getByText("Llegaste al tope de gasto con tu clave propia de IA.")).toHaveCount(1);
  await expect(page.getByTestId("avisos-de-gasto").getByRole("link", { name: "Ver la clave propia" })).toBeVisible();
  const cuerpo = await page.locator("main").innerText();
  expect(cuerpo).not.toMatch(/token|inferencia|payer|openrouter\/|modelo|margen|tarifa/i);
  await foto(page, "01-con-datos");
});

test("conversaciones: búsqueda y página en el servidor (URL), y el detalle", async ({ page }) => {
  await page.goto("/costos");
  await expect(page.getByText("Página 1 de 3 · 45 conversaciones")).toBeVisible();
  await page.getByRole("link", { name: "Siguiente" }).click();
  await expect(page).toHaveURL(/pagina=2/);
  await expect(page.getByText("Página 2 de 3")).toBeVisible();
  expect(estado.actual.consultas.some((c) => c.includes("conversaciones?") && c.includes("pagina=2") && c.includes("tamanio=20"))).toBe(true);
  // Por teclado: foco en la búsqueda, escribir y Enter (sin tocar el mouse).
  await page.getByLabel("Buscar por nombre o teléfono").focus();
  await page.keyboard.type("elena");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=elena/);
  await expect(page.getByRole("link", { name: /Elena Vera/ }).first()).toBeVisible();
  await expect(page.getByText(/Página 1 de 1 · \d+ conversaciones/)).toBeVisible();
  await foto(page, "02-busqueda");
  await page.getByLabel("Buscar por nombre o teléfono").fill("zzz-nadie");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Ninguna conversación coincide")).toBeVisible();
  await foto(page, "03-sin-resultados");
  await page.goto("/costos?q=elena");
  await page.getByRole("link", { name: /Elena Vera/ }).first().click();
  await expect(page.getByRole("heading", { name: "Respuestas de la conversación" })).toBeVisible();
  await expect(page.getByText("US$ 0,10").first()).toBeVisible();
  await expect(page.getByText("Sin dato", { exact: true }).first()).toBeVisible();
  await foto(page, "04-detalle");
  await page.goto("/costos/00000000-0000-4000-8000-ffffffffffff");
  await expect(page.getByText(/no encontr|no existe|404/i).first()).toBeVisible();
});

test("el mes se elige y llega a la API", async ({ page }) => {
  await page.goto("/costos");
  await page.locator(`select[name="mes"]`).selectOption("2026-11");
  await page.getByRole("button", { name: "Ver" }).click();
  await expect(page).toHaveURL(/mes=2026-11/);
  expect(estado.actual.consultas.some((c) => c.includes("resumen?mes=2026-11"))).toBe(true);
});

test("estado vacío: explica desde cuándo se mide", async ({ page }) => {
  poner(estadoVacio());
  await page.goto("/costos");
  await expect(page.getByText("Medimos tus costos desde el 20 nov 2026")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cuánto debés y a quién" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Topes de gasto" })).toBeVisible();
  await foto(page, "05-vacio");
});

test("topes: guarda lo que cambia; sin tope es vacío; los rechazos de la API se dicen", async ({ page }) => {
  await page.goto("/costos");
  const tope = page.getByLabel("Máximo de respuestas extra por mes");
  await expect(tope).toHaveValue("80");
  await expect(page.getByText("Tu plan permite hasta 100")).toBeVisible();
  await tope.fill("");
  await page.getByRole("button", { name: "Guardar topes" }).click();
  await expect(page.getByText("Guardamos tus topes.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)?.cuerpo).toMatchObject({ tope_extra_empresa: null, al_agotar: "EXTRA" });
  await foto(page, "06-topes-guardados");

  estado.actual.errorPut = { status: 400, cuerpo: { message: "El máximo de respuestas extra que permite tu plan es 100", tope_extra_maximo: 100 } };
  await tope.fill("500");
  await page.getByRole("button", { name: "Guardar topes" }).click();
  await expect(page.getByText("Tu plan permite hasta 100 respuestas extra por mes.", { exact: true })).toBeVisible();
  // El error va junto al campo que falló y el campo conserva lo escrito (no vuelve a «Sin tope»).
  await expect(tope).toHaveAttribute("aria-invalid", "true");
  const ids = (await tope.getAttribute("aria-describedby")) ?? "";
  expect(await page.locator(`#${ids.split(" ")[0]}`).innerText()).toContain("Tu plan permite hasta 100");
  await expect(tope).toHaveValue("500");
  await foto(page, "07-topes-sobre-el-maximo");

  estado.actual.errorPut = { status: 409, cuerpo: { message: "Tu plan no permite respuestas extra" } };
  await page.getByRole("button", { name: "Guardar topes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tu plan no permite respuestas extra" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Seguir respondiendo/ })).toHaveAttribute("aria-invalid", "true");

  const escrituras = estado.actual.escrituras.length;
  await tope.fill("-3");
  estado.actual.errorPut = null;
  await page.getByRole("button", { name: "Guardar topes" }).click();
  // El navegador ya frena un valor negativo (min=0): no llega ni a la acción.
  await expect(tope).toHaveJSProperty("validity.valid", false);
  expect(estado.actual.escrituras.length).toBe(escrituras);
});

test("sin permiso de respuestas extra: no se ofrece", async ({ page }) => {
  estado.actual.topes = { al_agotar: "DERIVAR", tope_extra_empresa: null, tope_clave_propia_usd: null, puede_extra: false, tope_extra_maximo: null };
  await page.goto("/costos");
  await expect(page.getByRole("radio", { name: /Seguir respondiendo con respuestas extra/ })).toBeDisabled();
  await expect(page.getByText("Tu plan no incluye respuestas extra")).toBeVisible();
});

test("clave propia: la clave nunca está en el HTML ni vuelve en el campo, ni tras un error ni tras guardar", async ({ page }) => {
  poner(estadoVacio());
  estado.actual.errorClave = { status: 400, cuerpo: { codigo: "CLAVE_SIN_SALDO", message: "La clave no tiene saldo. Cargá saldo en tu cuenta del proveedor y probá de nuevo." } };
  await page.goto("/costos");
  const campo = page.locator(`input[name="clave"]`);
  await expect(campo).toHaveAttribute("type", "password");
  await expect(campo).toHaveAttribute("autocomplete", "off");
  await campo.fill(CLAVE);
  await page.getByRole("button", { name: "Probar y guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no tiene saldo" })).toBeVisible();
  await expect(campo).toHaveValue("");
  expect(await page.content()).not.toContain(CLAVE);
  expect(page.url()).not.toContain("clave");
  await foto(page, "08-clave-sin-saldo");

  // El texto de la API repitiendo la clave tampoco aparece.
  estado.actual.errorClave = { status: 400, cuerpo: { message: `Rechazada: ${CLAVE}` } };
  await campo.fill(CLAVE);
  await page.getByRole("button", { name: "Probar y guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos guardar la clave" })).toBeVisible();
  expect(await page.content()).not.toContain(CLAVE);

  estado.actual.errorClave = null;
  await campo.fill(CLAVE);
  await page.getByRole("button", { name: "Probar y guardar" }).click();
  await expect(page.getByText("Probamos la clave y la guardamos")).toBeVisible();
  await expect(page.getByText("9f8e")).toHaveCount(0);
  await expect(page.getByText("4a", { exact: false }).first()).toBeVisible();
  expect(await page.content()).not.toContain(CLAVE);
  await expect(page.locator(`input[name="clave"]`)).toHaveValue("");
  await foto(page, "09-clave-guardada");
});

test("clave propia: rechazada, probar de nuevo y borrar con su confirmación", async ({ page }) => {
  estado.actual.clave = { usa_clave_propia: true, terminada_en: "a1b2", estado: "RECHAZADA", motivo: "SIN_SALDO", probada_en: "2026-12-12T13:00:00.000Z" };
  await page.goto("/costos");
  await expect(page.getByText("Tu cuenta del proveedor no tiene saldo")).toBeVisible();
  await foto(page, "10-clave-rechazada");
  estado.actual.clave = { usa_clave_propia: true, terminada_en: "a1b2", estado: "ACTIVA", motivo: null, probada_en: "2026-12-12T13:00:00.000Z" };
  await page.goto("/costos");
  await page.getByRole("button", { name: "Probar de nuevo" }).click();
  await expect(page.getByText("La clave funciona.", { exact: true })).toBeVisible();
  await page.locator("summary", { hasText: "Borrar la clave" }).click();
  await expect(page.getByText("Las respuestas vuelven a usar el plan de Novasis").first()).toBeVisible();
  await foto(page, "11-borrar-confirmacion");
  await page.getByRole("button", { name: /Sí, borrar la clave/ }).click();
  await expect(page.getByText("Hoy las respuestas de IA usan el plan de Novasis Conecta")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).toMatchObject({ metodo: "DELETE" });
  // El resultado de «Probar de nuevo» no queda de una clave que ya no existe.
  await expect(page.getByText("La clave funciona.", { exact: true })).toHaveCount(0);
});

test("interruptor apagado (404): la tarjeta de la clave no se muestra", async ({ page }) => {
  estado.actual.clave = "apagada";
  await page.goto("/costos");
  await expect(page.getByRole("heading", { name: "Topes de gasto" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clave propia de IA" })).toHaveCount(0);
  await expect(page.getByLabel("Máximo de gasto por mes con tu clave propia de IA (en dólares)")).toHaveCount(0);
});

test("un 403 lleva a /sin-acceso; el riel enlaza a Costos", async ({ page }) => {
  await page.goto("/costos");
  await expect(page.getByRole("link", { name: "Costos", exact: true }).first()).toHaveAttribute("aria-current", "page");
  estado.actual.forzar = 403;
  await page.goto("/costos");
  await expect(page).toHaveURL(/\/sin-acceso/);
});

test("vista angosta: la página no se desborda y las tablas se recorren con el teclado", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/costos");
  await expect(page.getByRole("heading", { name: "Conversaciones", exact: true })).toBeVisible();
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: window.innerWidth }));
  expect(ancho).toBeLessThanOrEqual(visible);
  const region = page.getByRole("region", { name: "Conversaciones con su gasto" });
  await region.focus();
  await expect(region).toBeFocused();
  await foto(page, "12-angosta");
});

test("sin sesión no entra", async ({ browser }) => {
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await page.goto("http://localhost:3020/costos");
  await expect(page).toHaveURL(/\/entrar/);
  await contexto.close();
});
