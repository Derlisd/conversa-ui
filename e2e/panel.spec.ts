import { expect, test } from "@playwright/test";

/**
 * El panel del tenant contra la API y la base de verdad (Task 7). El ruteo (ADMIN -> panel, AGENTE -> /sin-acceso, el selector
 * sin las empresas de AGENTE) se afirma donde se entra por la pantalla: `e2e/global-setup.ts` (el ADMIN cae en el panel) y
 * `e2e/entrar.spec.ts`. Acá: el marco del panel, con la sesión del ADMIN que produce el global-setup. **0 logins.**
 *
 * **Nada de lo que toca el techo ni el consumo de la empresa del ADMIN vive acá**: eso está en `panel-consumo.spec.ts`, por una
 * carrera. Ver ahí.
 */
test.use({ storageState: "e2e/.auth/admin.json" });

test.describe("un operador", () => {
  test.use({ storageState: "e2e/.auth/operador.json" });

  test("sigue cayendo en /hoy", async ({ page }) => {
    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/hoy$/);
    await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
  });
});

test("sin JavaScript el panel no queda en un 'Cargando…' eterno: dice por qué (Ruling P2-H, el mismo mecanismo que la consola)", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false, storageState: "e2e/.auth/admin.json" });
  try {
    const pagina = await contexto.newPage();
    await pagina.goto(`${baseURL}/mi-empresa`);
    const lienzo = pagina.getByRole("main");
    // `locator`, no `getByText`: el <noscript> se renderiza y se ve, pero getByText no lo encuentra.
    await expect(lienzo.locator("noscript p")).toBeVisible();
    await expect(lienzo.locator("noscript p")).toContainText("necesita JavaScript");
    // `toBeHidden()` también se cumple con CERO elementos: sin `toHaveCount(1)` borrar el <p> dejaría el test verde por ausencia.
    await expect(lienzo.locator("p", { hasText: "Cargando…" })).toHaveCount(1);
    await expect(lienzo.locator("p", { hasText: "Cargando…" })).toBeHidden();
  } finally {
    await contexto.close();
  }
});

test("desde una pantalla hija se llega a otra sin cerrar la sesión, y la actual está marcada (el panel no es un viaje de ida)", async ({ page }) => {
  await page.goto("/llaves");
  const riel = page.getByRole("navigation", { name: "Panel de tu empresa" });
  await expect(riel.getByRole("link")).toHaveText(["Mi empresa", "Bandeja", "Canales", "Bot", "Recordatorios", "Integración CRM", "Ruteo", "Ajustes de la bandeja", "Costos", "Equipo", "Llaves de API", "Hosts permitidos", "Webhooks"]);
  await expect(riel.locator('[aria-current="page"]')).toHaveText("Llaves de API");
  await riel.getByRole("link", { name: "Hosts permitidos" }).click();
  await expect(page).toHaveURL(/\/hosts$/);
  await expect(page.getByRole("heading", { name: "Hosts permitidos", level: 1 })).toBeVisible();
  await expect(riel.locator('[aria-current="page"]')).toHaveText("Hosts permitidos");
  await riel.getByRole("link", { name: "Mi empresa" }).click();
  await expect(page).toHaveURL(/\/mi-empresa$/);
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible(); // seguimos con la sesión
});
