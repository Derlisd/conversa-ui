import { test, expect } from "@playwright/test";

// OJO: la Task 3 convierte `/` en una redirección y MOVE estas afirmaciones a
// `/entrar`. Si este test se pone rojo entonces, se mueve, no se borra: es el
// que prueba que los tokens y las fuentes existen.
test("la página raíz sirve los tokens y las fuentes", async ({ page }) => {
  await page.goto("/");
  const raiz = page.locator(":root");
  await expect(raiz).toHaveCSS("--acento", "#e0a32e"); // normalizado a minúsculas por el navegador
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 19, 28)");
  const familia = await page.locator("body").evaluate((e) => getComputedStyle(e).fontFamily);
  expect(familia).toContain("Archivo");
});
