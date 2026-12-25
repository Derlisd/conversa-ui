import { expect, test } from "@playwright/test";

/**
 * Operadores (`/operadores`): la lista y el alta están a la vista. Alta y baja de operadores de verdad no se ejercen acá a
 * propósito: crearía personas con acceso a TODAS las empresas en la base compartida (y la baja podría dejar sin acceso a quien
 * corre la suite). Esas reglas (no quitarse a sí mismo, nunca cero) las prueban la API y `operadores/acciones.test.ts`.
 */
test("la lista de operadores se ve, con buscador y alta, y el riel la enlaza", async ({ page }) => {
  await page.goto("/hoy");
  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Operadores" }).click();
  await expect(page).toHaveURL(/\/operadores$/);
  await expect(page.getByRole("heading", { name: "Operadores", level: 1 })).toBeVisible();
  await expect(page.getByRole("table", { name: "Operadores" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Buscar operadores" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Agregar operador" })).toBeVisible();
  const email = process.env.E2E_OPERADOR_EMAIL;
  if (email) await expect(page.getByRole("row").filter({ hasText: email })).toHaveCount(1);
});

test("un email inválido en el alta se rechaza sin llegar a la API", async ({ page }) => {
  await page.goto("/operadores");
  // Mientras llega la página, Next tiene además una copia oculta del formulario.
  await page.getByLabel("Email").filter({ visible: true }).fill("esto-no-es-un-email");
  // El navegador frena el envío (type=email): el formulario sigue ahí y no aparece ningún resultado.
  await page.getByRole("button", { name: "Agregar operador" }).click();
  await expect(page.getByRole("status").filter({ hasText: "ya es operadora" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/operadores$/);
});
