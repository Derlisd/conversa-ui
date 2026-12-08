import { test, expect } from "@playwright/test";

// Ruling P2-A: `/` es una redirección desde la Task 3, así que estas afirmaciones
// viven en `/entrar`, una pantalla real que usa los tokens. Si este test se pone
// rojo, se arregla, no se borra: es el único que prueba que el sistema de tokens
// y las fuentes existen. `/entrar` se mira sin sesión, como la ve quien llega.
test.use({ storageState: { cookies: [], origins: [] } });

// [token, oscuro, claro]: los --nv-* del kit (los que resuelve el tema del ERP), no los nombres viejos de la consola.
const TOKENS: [string, string, string][] = [
  ["--nv-canvas", "#0a0a0a", "#f1f5f9"],
  ["--nv-surface", "#0a0a0a", "#fff"] /* el minificador lo acorta */,
  ["--nv-ink", "#f1f5f9", "#1e293b"],
  ["--nv-muted", "#94a3b8", "#617087"],
  ["--nv-primary", "#7375f2", "#5457cd"],
  ["--nv-ok", "#66bb6a", "#2e7d32"],
  ["--nv-warn", "#ffa726", "#ed6c02"],
  ["--nv-bad", "#f44336", "#d32f2f"],
  ["--nv-subtle", "#141414", "#f1f5f9"],
  ["--nv-line", "#1e293b", "#e2e8f0"],
  ["--nv-card", "#141414", "#fff"],
  ["--nv-ring", "#6366f1", "#6366f1"],
];
// Los alias viejos (--fondo, --texto…) apuntan a los tokens nuevos: lo que queda por migrar se ve del mismo tema.
const ALIAS: [string, string, string][] = [
  ["--fondo", "#0a0a0a", "#f1f5f9"],
  ["--texto", "#f1f5f9", "#1e293b"],
];
const FONDO_RGB = { dark: "rgb(10, 10, 10)", light: "rgb(241, 245, 249)" };

for (const tema of ["dark", "light"] as const) {
  test.describe(`tema ${tema}`, () => {
    test.use({ colorScheme: tema });

    test("la pantalla de entrar sirve los tokens y las fuentes", async ({ page }) => {
      await page.goto("/entrar");
      const raiz = page.locator(":root");
      for (const [token, oscuro, claro] of TOKENS) {
        await expect(raiz, token).toHaveCSS(token, tema === "dark" ? oscuro : claro);
      }
      for (const [token, oscuro, claro] of ALIAS) {
        await expect(raiz, token).toHaveCSS(token, tema === "dark" ? oscuro : claro);
      }
      await expect(page.locator("body")).toHaveCSS("background-color", FONDO_RGB[tema]);

      const familia = await page.locator("body").evaluate((e) => getComputedStyle(e).fontFamily);
      expect(familia).toContain("Geist");
      await expect(raiz, "--fuente-display").toHaveCSS("--fuente-display", /Space Grotesk/);
      await expect(raiz, "--fuente-cuerpo").toHaveCSS("--fuente-cuerpo", /Geist/);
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
    await expect(page.locator(":root")).toHaveCSS("--nv-canvas", "#0a0a0a");
  });
});
test.describe("data-theme explícito (2)", () => {
  test.use({ colorScheme: "dark" });
  test("data-theme=light gana a un sistema en oscuro", async ({ page }) => {
    await page.goto("/entrar");
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await expect(page.locator(":root")).toHaveCSS("--nv-canvas", "#f1f5f9");
  });
});
