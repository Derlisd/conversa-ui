import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Antes de hidratar no se puede enviar: el botón de guardar se ve y está deshabilitado. `bloquearJs` deja la página así para siempre
 * (el HTML llega y los scripts en línea lo completan, pero React no hidrata) y devuelve los POST que salieron.
 */
export async function bloquearJs(page: Page) {
  const envios: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") envios.push(r.url());
  });
  await page.route("**/_next/static/**/*.js", (r) => r.abort());
  return envios;
}

/** Intenta enviar con Enter en `campo` (o, sin campos, haciendo clic en el botón) y afirma que no salió nada ni viajó en la URL. */
export async function noSeEnvia(page: Page, envios: string[], boton: Locator, campo?: Locator) {
  await expect(boton).toBeVisible();
  await expect(boton).toBeDisabled();
  const url = page.url();
  if (campo) await campo.press("Enter");
  else await boton.click({ force: true });
  // No hay nada que esperar: se deja el margen en el que un envío nativo habría salido.
  await page.waitForTimeout(1_500);
  expect(envios, "no salió ningún POST").toEqual([]);
  expect(page.url(), "la URL no cambió").toBe(url);
}

/** Los archivos de JavaScript llegan tarde: la página se ve y se puede completar antes de hidratar. Ir con `waitUntil: "commit"`. */
export async function javascriptLento(page: Page) {
  await page.route("**/_next/static/**/*.js", async (ruta) => {
    await new Promise((r) => setTimeout(r, 2_500));
    await ruta.continue().catch(() => {});
  });
}

/** Afirma que todo lo escrito hasta acá fue antes de hidratar y espera a que el botón se habilite solo. */
export async function esperarHidratacion(boton: Locator) {
  await expect(boton, "todo esto se escribió antes de hidratar").toBeDisabled();
  await expect(boton).toBeEnabled({ timeout: 60_000 });
}
