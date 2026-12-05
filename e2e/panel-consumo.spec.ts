import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/**
 * El consumo contra el techo en el panel (Task 10). Sesión del ADMIN del global-setup: **0 logins**, y **sin tocar su
 * techo ni su plan** (ruling P4-I: es 100 con 86 mensajes y otros specs afirman sobre eso).
 *
 * Por eso el caso de pasarse del 100 % NO se prueba acá: requeriría mover el techo o el consumo de esa empresa, y
 * entrar a otra requeriría otro login. Ese caso (150 % dice 150, la barra se topea en 100, el exceso se dice aparte)
 * está en vitest sobre la función pura (`lib/panel.test.ts`) y sobre el componente (`componentes/barra-techo.test.tsx`).
 * Acá se prueba lo que sí es del browser: que la barra, al 86 %, mide el 86 % de SU caja y no se sale.
 */
test.use({ storageState: "e2e/.auth/admin.json" });

const { nombre } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { nombre: string };

test("al 86 % la cifra y el dibujo coinciden, y la barra no se sale de su caja", async ({ page }) => {
  await page.goto("/mi-empresa");
  await expect(page.getByRole("heading", { name: nombre, level: 1 })).toBeVisible();
  const meter = page.getByRole("meter");
  await expect(meter).toHaveAttribute("aria-valuetext", "86%");
  await expect(page.getByText("86%", { exact: true })).toBeVisible();
  const caja = await meter.boundingBox();
  const relleno = await meter.locator("span").boundingBox();
  expect(caja && relleno).toBeTruthy();
  expect(relleno!.width).toBeLessThanOrEqual(caja!.width);
  expect(Math.round((relleno!.width / caja!.width) * 100)).toBe(86);
});

test("dentro del techo no hay aviso de exceso", async ({ page }) => {
  await page.goto("/mi-empresa");
  await expect(page.getByRole("meter")).toBeVisible();
  await expect(page.getByText(/te pasaste del techo/i)).toHaveCount(0);
});
