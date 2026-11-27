import { test, expect } from "@playwright/test";

// Ruling P2-A: `/` es una redirección desde la Task 3, así que estas afirmaciones
// viven en `/entrar`, una pantalla real que usa los tokens. Si este test se pone
// rojo, se arregla, no se borra: es el único que prueba que el sistema de tokens
// y las fuentes existen. `/entrar` se mira sin sesión, como la ve quien llega.
test.use({ storageState: { cookies: [], origins: [] } });

// [token, oscuro, claro]
const TOKENS: [string, string, string][] = [
  ["--fondo", "#0f131c", "#f2f0ea"],
  ["--superficie", "#161b27", "#fff"] /* el minificador lo acorta */,
  ["--texto", "#e9e4d8", "#161b27"],
  ["--apagado", "#8e94a6", "#5c6478"],
  ["--acento", "#e0a32e", "#8f5f12"],
  ["--bien", "#5a9e78", "#3f7a5a"],
  ["--atencion", "#cf8438", "#a2641f"],
  ["--mal", "#c9544f", "#a33c38"],
  ["--panel-2", "#1c2231", "#f7f5ef"],
  ["--borde", "#262d3e", "#dfdace"],
  ["--hilo-3", "#5c6478", "#8e94a6"],
  ["--quieto", "#4a5266", "#a8aebe"],
];
const FONDO_RGB = { dark: "rgb(15, 19, 28)", light: "rgb(242, 240, 234)" };

for (const tema of ["dark", "light"] as const) {
  test.describe(`tema ${tema}`, () => {
    test.use({ colorScheme: tema });

    test("la pantalla de entrar sirve los tokens y las fuentes", async ({ page }) => {
      await page.goto("/entrar");
      const raiz = page.locator(":root");
      for (const [token, oscuro, claro] of TOKENS) {
        await expect(raiz, token).toHaveCSS(token, tema === "dark" ? oscuro : claro);
      }
      await expect(page.locator("body")).toHaveCSS("background-color", FONDO_RGB[tema]);

      const familia = await page.locator("body").evaluate((e) => getComputedStyle(e).fontFamily);
      expect(familia).toContain("Archivo");
      await expect(raiz, "--fuente-display").toHaveCSS("--fuente-display", /Chivo/);
      await expect(raiz, "--fuente-cuerpo").toHaveCSS("--fuente-cuerpo", /Archivo/);
      await expect(raiz, "--fuente-datos").toHaveCSS("--fuente-datos", /IBM Plex Mono/);
    });
  });
}

// El selector explícito gana a la preferencia del sistema, en los dos sentidos.
test.describe("data-theme explícito", () => {
  test.use({ colorScheme: "light" });
  test("data-theme=dark gana a un sistema en claro", async ({ page }) => {
    await page.goto("/entrar");
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await expect(page.locator(":root")).toHaveCSS("--fondo", "#0f131c");
  });
});
test.describe("data-theme explícito (2)", () => {
  test.use({ colorScheme: "dark" });
  test("data-theme=light gana a un sistema en oscuro", async ({ page }) => {
    await page.goto("/entrar");
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await expect(page.locator(":root")).toHaveCSS("--fondo", "#f2f0ea");
  });
});
