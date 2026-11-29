import type { Locator, Page } from "@playwright/test";

/**
 * Las alertas de "Hoy", una por ítem. Los grupos por empresa son ítems de la lista «Necesita tu atención» y cada
 * grupo trae su propia lista con sus alertas: un `getByRole("listitem")` suelto agarraría el grupo Y la alerta
 * (dos coincidencias por la misma). Acá se baja a la lista interna: sólo las alertas.
 */
export const alertasDeHoy = (page: Page): Locator => page.getByRole("list", { name: "Necesita tu atención" }).getByRole("list").getByRole("listitem");
