import type { Page } from "@playwright/test";

/** Elige una opción de un `Select` del kit (Radix): abre el desplegable por su etiqueta y toca la opción por su texto. */
export async function elegir(page: Page, etiqueta: string, opcion: string): Promise<void> {
  await page.getByLabel(etiqueta, { exact: true }).locator("visible=true").click();
  await page.getByRole("option", { name: opcion, exact: true }).click();
}
