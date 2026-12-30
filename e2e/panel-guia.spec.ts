import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { expect, test } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";
import { guiaInicial, levantarApiGuiaFalsa } from "./api-falsa-guia.ts";

/** La guía de venta en `/bot/guia`, contra la API de mentira (`playwright.guia.config.ts`). */
test.skip(process.env.GUIA_API_FALSA !== "1", "Usar playwright.guia.config.ts (API falsa)");
test.describe.configure({ mode: "serial" });

const CAPTURAS = process.env.GUIA_CAPTURAS ?? "test-results/capturas-guia";
const estado = { actual: guiaInicial() };
let api: Server;

function jwtDeMentira(): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "none" })}.${b({ sub: "u1", email: "admin@ejemplo.com", tenant_id: "t1", exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

test.beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  api = await levantarApiGuiaFalsa(estado, 3472);
});
test.afterAll(() => new Promise<void>((ok) => (api ? api.close(() => ok()) : ok())));
test.beforeEach(async ({ context }) => {
  estado.actual = guiaInicial();
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: jwtDeMentira(), url: "http://localhost:3471", httpOnly: true, sameSite: "Lax", secure: true }]);
});

test("encender, aceptar el borrador y editar una categoría", async ({ page }) => {
  await page.goto("/bot/guia");
  const general = page.getByRole("switch", { name: "Usar la guía de venta" });
  await expect(general).not.toBeChecked();
  await page.screenshot({ path: `${CAPTURAS}/01-escritorio.png`, fullPage: true });
  await general.click();
  await expect(page.getByText("Encendiste la guía de venta.")).toBeVisible();

  const juguetes = page.getByRole("article", { name: "Juguetes" });
  await juguetes.getByRole("button", { name: "Usar esta sugerencia" }).click();
  await expect(juguetes.getByText("Sugerida por la IA")).toBeVisible();

  const electronica = page.getByRole("article", { name: "Electrónica" });
  await electronica.getByRole("button", { name: "Configurar Electrónica" }).click();
  await electronica.getByRole("textbox", { name: "Pregunta 1" }).fill("¿Para qué lo necesitás?");
  await electronica.getByRole("button", { name: "Guardar" }).click();
  await expect(electronica.getByText("Editada por tu equipo")).toBeVisible();
  await expect(electronica.getByText("¿Para qué lo necesitás?")).toBeVisible();
});

for (const esquema of ["light", "dark"] as const) {
  test(`en el teléfono, ${esquema}: sin desplazamiento horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: esquema });
    await page.goto("/bot/guia");
    await expect(page.getByRole("article", { name: "Juguetes" })).toBeVisible();
    await page.getByRole("article", { name: "Electrónica" }).getByRole("button", { name: "Configurar Electrónica" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${CAPTURAS}/02-telefono-${esquema}.png`, fullPage: true });
  });
}
