import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";
import { estadoBotInicial, levantarApiBotFalsa } from "./api-falsa-bot.ts";

/** Las habilidades del bot en `/bot`, contra la API de mentira (`playwright.habilidades.config.ts`). */
test.skip(process.env.HABILIDADES_API_FALSA !== "1", "Usar playwright.habilidades.config.ts (API falsa)");
test.describe.configure({ mode: "serial" });

const CAPTURAS = process.env.HABILIDADES_CAPTURAS ?? "test-results/capturas-habilidades";
const estado = { actual: estadoBotInicial() };
let api: Server;

function jwtDeMentira(): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "none" })}.${b({ sub: "u1", email: "admin@ejemplo.com", tenant_id: "t1", exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

test.beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  api = await levantarApiBotFalsa(estado, 3198);
});
test.afterAll(() => new Promise<void>((ok) => (api ? api.close(() => ok()) : ok())));
test.beforeEach(async ({ context }) => {
  estado.actual = estadoBotInicial();
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: jwtDeMentira(), url: "http://localhost:3021", httpOnly: true, sameSite: "Lax", secure: true }]);
});
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true });

test("apagadas: Cuotas deshabilitada y con su requisito; encender, elegir y guardar persiste", async ({ page }) => {
  await page.goto("/bot");
  await expect(page.getByText("Habilidades", { exact: true })).toBeVisible();
  const cuotas = page.getByRole("switch", { name: "Cuotas" });
  await expect(cuotas).toBeDisabled();
  await expect(page.getByText("Primero activá «Condiciones comerciales».").first()).toBeVisible();
  await foto(page, "01-apagadas");

  await page.getByRole("switch", { name: "Condiciones comerciales" }).click();
  await expect(cuotas).toBeEnabled();
  await page.getByRole("radio", { name: /Lo hace Además toma/ }).check();
  await cuotas.click();
  await page.getByRole("radio", { name: /Prepara y una persona aprueba Deja la solicitud/ }).check();
  await expect(page.getByText("Al activarla, el bot revisa cada precio antes de enviarlo.")).toBeVisible();
  await foto(page, "02-encendidas");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).toMatchObject({ habilidades: { condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: true, libertad: "PROPONE" } } });
  await page.reload();
  await expect(page.getByRole("switch", { name: "Cuotas" })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Lo hace Además toma/ })).toBeChecked();
  await foto(page, "03-guardadas");
});

test("las habilidades nuevas explican lo que hacen con las palabras del plan", async ({ page }) => {
  await page.goto("/bot");
  await expect(page.getByText("Mira las fotos que manda el cliente, busca productos parecidos y pasa los comprobantes de pago a una persona. Cada foto es una consulta de IA (la ves en Costos).")).toBeVisible();
  await expect(page.getByText("Le recuerda al cliente el carrito o lo que quedó pensando, con el precio de hoy.")).toBeVisible();
  await expect(page.getByText("Mueve las oportunidades del CRM del ERP por lo que pasa en la conversación.")).toBeVisible();
  await foto(page, "09-habilidades-nuevas");
});

test("apagar Condiciones comerciales apaga Cuotas al guardar", async ({ page }) => {
  estado.actual.habilidades = { condiciones_comerciales: { activa: true, libertad: "INFORMA" }, cuotas: { activa: true, libertad: "PROPONE" } };
  await page.goto("/bot");
  await page.getByRole("switch", { name: "Condiciones comerciales" }).click();
  await expect(page.getByRole("switch", { name: "Cuotas" })).toBeDisabled();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.habilidades.cuotas).toEqual({ activa: false, libertad: "PROPONE" });
});

test("el requisito del control de cifras se muestra", async ({ page }) => {
  estado.actual.habilidades.condiciones_comerciales.activa = true;
  estado.actual.validadorBajo = true;
  await page.goto("/bot");
  await expect(page.getByText(/Validador de números/)).toBeVisible();
  await foto(page, "04-control-de-cifras");
});

test("API vieja: sin tarjeta y sin el campo en el PUT", async ({ page }) => {
  estado.actual.conHabilidades = false;
  estado.actual.conMaxFotos = false;
  await page.goto("/bot");
  await expect(page.getByText("Compras", { exact: true })).toBeVisible();
  await expect(page.getByText("Habilidades", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).not.toHaveProperty("habilidades");
  expect(estado.actual.escrituras.at(-1)).not.toHaveProperty("max_fotos");
  await expect(page.getByText("Fotos de productos por respuesta")).toHaveCount(0);
  await foto(page, "05-api-vieja");
});

test("máximo de fotos: se ve con la sugerencia, un valor inválido no se envía, y 3 y 0 se guardan y persisten", async ({ page }) => {
  await page.goto("/bot");
  const campo = page.getByLabel("Fotos de productos por respuesta");
  await expect(campo).toHaveValue("5");
  await expect(page.getByText("Cada foto es un mensaje más. Te sugerimos 3.")).toBeVisible();
  await foto(page, "06-fotos-por-defecto");

  await campo.fill("9");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("El máximo de fotos por respuesta debe ser un número entero entre 0 y 5.")).toBeVisible();
  expect(estado.actual.escrituras).toHaveLength(0);
  await foto(page, "07-fotos-invalido");

  await campo.fill("3");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).toMatchObject({ max_fotos: 3 });
  await page.reload();
  await expect(page.getByLabel("Fotos de productos por respuesta")).toHaveValue("3");
  await foto(page, "08-fotos-guardado");

  await page.getByLabel("Fotos de productos por respuesta").fill("0");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.escrituras.at(-1)).toMatchObject({ max_fotos: 0 });
  expect(estado.actual.maxFotos).toBe(0);
});

test("descuento especial: pide Recordatorios y, si la API responde 409, muestra el aviso con el enlace", async ({ page }) => {
  estado.actual.habilidades.condiciones_comerciales.activa = true;
  await page.goto("/bot");
  await expect(page.getByText("Activá Recordatorios para que el bot le recuerde al cliente un descuento aprobado que no usó.")).toBeVisible();
  await expect(page.getByText(/Precios del bot/)).toBeVisible();
  await page.getByRole("switch", { name: "Descuento especial" }).click();
  await page.getByRole("radio", { name: /Prepara y una persona aprueba Pide el descuento/ }).check();
  await foto(page, "10-descuento-encendido");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Para usar el descuento especial tenés que tener prendidos los Recordatorios.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir a Recordatorios" })).toHaveAttribute("href", "/seguimientos");
  await foto(page, "11-descuento-409");
  await page.getByRole("switch", { name: "Recordatorios" }).click();
  // Tras un error el formulario se reinicia: el encendido del descuento se vuelve a marcar.
  if (!(await page.getByRole("switch", { name: "Descuento especial" }).isChecked())) await page.getByRole("switch", { name: "Descuento especial" }).click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect(estado.actual.habilidades.descuento_especial).toEqual({ activa: true, libertad: "PROPONE" });
  await foto(page, "12-descuento-guardado");
});
