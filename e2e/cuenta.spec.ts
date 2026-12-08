import { expect, test } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";

/**
 * Tu cuenta: quién soy y salir (ruling P2-K). Antes no había ninguna forma de cerrar sesión en toda la consola.
 * Hace 0 logins: cada test arranca con la sesión del `globalSetup` en su PROPIO contexto, así que salir acá
 * no le quita la sesión a ningún otro spec.
 */

test("dice quién soy, con el email de la sesión", async ({ page }) => {
  const email = process.env.E2E_OPERADOR_EMAIL;
  test.skip(!email, "falta E2E_OPERADOR_EMAIL");
  await page.goto("/cuenta");
  await expect(page.getByRole("heading", { name: "Tu cuenta", level: 1 })).toBeVisible();
  const dato = page.getByRole("main").getByText(email!, { exact: true }).locator("visible=true");
  await expect(dato).toBeVisible();
  expect((await dato.evaluate((el) => getComputedStyle(el).fontFamily)).toLowerCase(), "el email va en la fuente de datos").toContain("plex");
  await expect(page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Tu cuenta" })).toHaveAttribute("aria-current", "page");
});

test("entrar, salir, y /hoy vuelve a pedir credenciales", async ({ page, context }) => {
  // Entrada: con la sesión viva, /hoy muestra la pantalla de verdad (no una redirección).
  await page.goto("/hoy");
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === NOMBRE_COOKIE_SESION), "hay cookie antes de salir").toBe(true);

  await page.goto("/cuenta");
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === NOMBRE_COOKIE_SESION), "la cookie se borró").toBe(false);

  // Y la consola no se deja ver sin credenciales: ni /hoy ni /cuenta ni /consumo.
  for (const ruta of ["/hoy", "/cuenta", "/consumo"]) {
    await page.goto(ruta);
    await expect(page, ruta).toHaveURL(/\/entrar$/);
  }
});
