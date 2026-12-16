import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";
import { ID_EMPRESA_FALSA, estadoSeguimientoInicial, levantarApiSeguimientoFalsa } from "./api-falsa-seguimiento.ts";

/** Recordatorios en `/seguimientos` y en la consola, contra la API de mentira (`playwright.seguimientos.config.ts`). */
test.skip(process.env.SEGUIMIENTOS_API_FALSA !== "1", "Usar playwright.seguimientos.config.ts (API falsa)");
test.describe.configure({ mode: "serial" });

const CAPTURAS = process.env.SEGUIMIENTOS_CAPTURAS ?? "test-results/capturas-seguimientos";
const estado = { actual: estadoSeguimientoInicial() };
let api: Server;

function jwtDeMentira(): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "none" })}.${b({ sub: "u1", email: "admin@ejemplo.com", tenant_id: "t1", exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

test.beforeAll(async () => {
  mkdirSync(CAPTURAS, { recursive: true });
  api = await levantarApiSeguimientoFalsa(estado, 3197);
});
test.afterAll(() => new Promise<void>((ok) => (api ? api.close(() => ok()) : ok())));
test.beforeEach(async ({ context }) => {
  estado.actual = estadoSeguimientoInicial();
  await context.addCookies([{ name: NOMBRE_COOKIE_SESION, value: jwtDeMentira(), url: "http://localhost:3022", httpOnly: true, sameSite: "Lax", secure: true }]);
});
const foto = (page: Page, nombre: string) => page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true });
const ultima = () => estado.actual.escrituras.at(-1);

test("la pantalla: franja del mes, configuración, canales con el costo de Meta y la lista", async ({ page }) => {
  await page.goto("/seguimientos");
  await expect(page.getByRole("heading", { name: "Recordatorios", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Panel de tu empresa" }).getByRole("link", { name: "Recordatorios" })).toBeVisible();
  await expect(page.getByText("Bajas", { exact: true })).toBeVisible();
  await expect(page.getByText(/Fuera de las 24 h cada recordatorio es un mensaje de marketing que te cobra Meta \(≈ US\$ 0,06\)/)).toBeVisible();
  await expect(page.getByText("Calidad del número: Regular")).toBeVisible();
  await expect(page.getByText("En revisión de Meta")).toBeVisible();
  await expect(page.getByRole("table", { name: "Recordatorios" })).toBeVisible();
  await foto(page, "01-pantalla");
});

test("costo de la plantilla sin tarifa: «Sin dato», nunca cero", async ({ page }) => {
  estado.actual.config.costo_plantilla = null;
  await page.goto("/seguimientos");
  await expect(page.getByText("te cobra Meta (Sin dato)")).toBeVisible();
  await foto(page, "02-costo-sin-dato");
});

test("configurar: encender, cambiar las horas y el tope; guardar persiste", async ({ page }) => {
  await page.goto("/seguimientos");
  await expect(page.getByRole("switch", { name: "Descuento aprobado sin usar" })).toBeDisabled();
  await expect(page.getByText("Requiere Descuento especial")).toBeVisible();
  await page.getByRole("switch", { name: "Lo está pensando" }).click();
  await page.getByRole("textbox", { name: /Cuántas horas/ }).first().fill("2, 20");
  await page.getByRole("radio", { name: /^1 recordatorio/ }).check();
  await foto(page, "03-config-editada");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardamos los cambios.")).toBeVisible();
  expect(ultima()?.cuerpo).toEqual({ motivos: [{ clave: "CARRITO", intentos_horas: [2, 20] }, { clave: "LO_PIENSA", activo: true }], tope_por_contacto_7d: 1 });
  await page.reload();
  await expect(page.getByRole("switch", { name: "Lo está pensando" })).toBeChecked();
  await expect(page.getByRole("textbox", { name: /Cuántas horas/ }).first()).toHaveValue("2, 20");
  await expect(page.getByRole("radio", { name: /^1 recordatorio/ })).toBeChecked();
  await foto(page, "04-config-guardada");
});

test("horas fuera de rango: se avisa sin llamar a la API", async ({ page }) => {
  await page.goto("/seguimientos");
  await page.getByRole("textbox", { name: /Cuántas horas/ }).first().fill("60");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/Escribí de 1 a 3 horas/)).toBeVisible();
  expect(estado.actual.escrituras).toHaveLength(0);
  await foto(page, "05-horas-invalidas");
});

test("horario propio: se elige y se guarda; volver al del bot lo borra", async ({ page }) => {
  await page.goto("/seguimientos");
  await expect(page.getByText(/Hoy rige: Lunes 09:00–20:00/)).toBeVisible();
  await page.getByRole("radio", { name: /Elegir un horario propio/ }).check();
  await page.getByLabel("Lunes, hasta").fill("18:00");
  await foto(page, "06-horario-propio");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardamos los cambios.")).toBeVisible();
  expect((ultima()?.cuerpo as { horario: { lun: unknown } }).horario.lun).toEqual([{ desde: "09:00", hasta: "18:00" }]);
  await page.getByRole("radio", { name: /Usar el horario de atención del bot/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  // El aviso del primer guardado sigue en pantalla: se espera la segunda escritura en la API, no el texto.
  await expect.poll(() => estado.actual.escrituras.length).toBe(2);
  expect(ultima()?.cuerpo).toEqual({ horario: null });
});

test("pausa por calidad: aviso en rojo con la causa y «Reactivar»", async ({ page }) => {
  (estado.actual.config.motivos as { clave: string; pausado: unknown }[])[0].pausado = { desde: "2026-12-15T10:00:00Z", causa: "BAJAS" };
  await page.goto("/seguimientos");
  await expect(page.getByText(/«Carrito sin terminar» está pausado/)).toBeVisible();
  await expect(page.getByText(/Muchos clientes pidieron no recibir más mensajes/)).toBeVisible();
  await expect(page.getByRole("switch", { name: "Carrito sin terminar" })).toBeDisabled();
  await foto(page, "07-pausa-calidad");
  await page.getByRole("button", { name: "Reactivar" }).click();
  // Al reactivarse, el aviso se va solo (la lista se relee sin la pausa) y el interruptor queda a mano.
  await expect(page.getByText(/está pausado/)).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Carrito sin terminar" })).toBeEnabled();
  expect(ultima()?.cuerpo).toEqual({ motivos: [{ clave: "CARRITO", activo: true }] });
  await page.reload();
  await expect(page.getByText(/está pausado/)).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Carrito sin terminar" })).toBeEnabled();
});

test("la lista: filtros, búsqueda y página viven en la URL y sobreviven al refresco", async ({ page }) => {
  await page.goto("/seguimientos?estado=CERRADO&motivo=CARRITO&pagina=1");
  await expect(page.getByText(/recordatorios$/).first()).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/estado=CERRADO/);
  await expect(page).toHaveURL(/motivo=CARRITO/);
  await expect(page.getByText("Programado", { exact: true })).toHaveCount(0);
  await foto(page, "08-filtros");
  await page.goto("/seguimientos?pagina=3&tamanio=20");
  await expect(page.getByRole("table", { name: "Recordatorios" })).toBeVisible();
  await expect(page).toHaveURL(/pagina=3/);
  await foto(page, "09-pagina-3");
  await page.goto("/seguimientos?pagina=9");
  await expect(page).toHaveURL(/pagina=3/);
});

test("el buscador: nombre, número completo o últimos 4 dígitos; un pedazo no busca", async ({ page }) => {
  await page.goto("/seguimientos");
  const buscar = page.getByRole("textbox", { name: /Buscar recordatorios por nombre, número completo o últimos 4 dígitos/ });
  await expect(buscar).toHaveAttribute("placeholder", "Nombre o teléfono");
  await buscar.fill("benitez");
  await expect(page).toHaveURL(/q=benitez/);
  await expect(page.getByText("Ana Benítez").first()).toBeVisible();
  await buscar.fill("0037");
  await expect(page).toHaveURL(/q=0037/);
  await expect(page.getByText(/\+595 ••• ••0037/).first()).toBeVisible();
  await buscar.fill("98111");
  await expect(page.getByText("Ningún recordatorio coincide con la búsqueda.")).toBeVisible();
  await expect(page.getByText(/Un pedazo del número no alcanza/).first()).toBeVisible();
  await foto(page, "10-busqueda-sin-resultados");
  await page.getByRole("button", { name: "Limpiar búsqueda y filtros" }).click();
  await expect(page).toHaveURL(/\/seguimientos$/);
});

test("cancelar con confirmación: por teclado, y la fila pasa a «Cancelado»", async ({ page }) => {
  await page.goto("/seguimientos?estado=ACTIVO");
  const boton = page.getByRole("button", { name: /^Acciones \(/ }).first();
  await boton.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Cancelar recordatorio" }).click();
  const dialogo = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(dialogo).toContainText("No va a salir ningún mensaje más");
  await foto(page, "11-cancelar-confirmacion");
  await page.keyboard.press("Escape");
  await expect(dialogo).toBeHidden();
  await expect(boton).toBeFocused();
  expect(estado.actual.escrituras).toHaveLength(0);
  await boton.click();
  await page.getByRole("menuitem", { name: "Cancelar recordatorio" }).click();
  await dialogo.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(page.getByText("Cancelamos el recordatorio: no va a salir ningún mensaje más.")).toBeVisible();
  expect(ultima()?.ruta).toMatch(/\/cancelar$/);
  await foto(page, "12-cancelado");
});

test("permiso y bajas: registrar una baja con nota", async ({ page }) => {
  await page.goto("/seguimientos?estado=ACTIVO");
  await page.getByRole("button", { name: /^Acciones \(/ }).first().click();
  await page.getByRole("menuitem", { name: "Permiso y bajas" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo.getByRole("heading", { name: /^Permiso y bajas de \S/ })).toBeVisible();
  await dialogo.getByRole("button", { name: "Registrar" }).click();
  await foto(page, "13-permiso-vacio");
  await dialogo.getByRole("radio", { name: /Pidió no recibir más mensajes/ }).check();
  await dialogo.getByLabel(/Nota/).fill("abc");
  await dialogo.getByRole("button", { name: "Registrar" }).click();
  await foto(page, "14-permiso-nota-corta");
  await dialogo.getByLabel(/Nota/).fill("Lo pidió por teléfono");
  await dialogo.getByRole("button", { name: "Registrar" }).click();
  await expect(dialogo.getByText(/Registramos que no quiere recibir recordatorios/)).toBeVisible();
  expect(ultima()?.cuerpo).toEqual({ baja: true, nota: "Lo pidió por teléfono" });
  await foto(page, "15-permiso-hecho");
});

test("API vieja (404): la sección no está en el riel y la página no existe", async ({ page }) => {
  estado.actual.conRecordatorios = false;
  await page.goto("/mi-empresa");
  await expect(page.getByRole("navigation", { name: "Panel de tu empresa" }).getByRole("link", { name: "Canales" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Panel de tu empresa" }).getByRole("link", { name: "Recordatorios" })).toHaveCount(0);
  await page.goto("/seguimientos");
  await expect(page.getByText("No encontramos eso")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recordatorios", level: 1 })).toHaveCount(0);
  await foto(page, "16-api-vieja");
});

test("vista angosta: sin desborde horizontal de la página", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/seguimientos");
  await expect(page.getByRole("heading", { name: "Recordatorios", level: 1 })).toBeVisible();
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(1);
  await foto(page, "17-angosta");
});

test("a 1280 px la tabla no se desborda y cada fila tiene su menú «Acciones»", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/seguimientos?estado=ACTIVO");
  const tabla = page.getByRole("table", { name: "Recordatorios" });
  await expect(tabla).toBeVisible();
  const botones = page.getByRole("button", { name: /^Acciones \(/ });
  await expect(botones.first()).toBeVisible();
  const caja = await botones.first().boundingBox();
  const contenedor = await tabla.boundingBox();
  expect(caja && contenedor && caja.x + caja.width <= contenedor.x + contenedor.width + 1).toBe(true);
  await foto(page, "01-pantalla");
});

test("AGENTE: ve la lista en solo lectura, sin configuración, resumen, cancelar ni permiso", async ({ page }) => {
  estado.actual.rol = "AGENTE";
  await page.goto("/seguimientos");
  await expect(page).toHaveURL(/\/seguimientos$/);
  await expect(page.getByRole("heading", { name: "Recordatorios", level: 1 })).toBeVisible();
  await expect(page.getByRole("table", { name: "Recordatorios" })).toBeVisible();
  await expect(page.getByText("Ana Benítez").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Acciones \(/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Guardar|Cancelar|Permiso/ })).toHaveCount(0);
  await expect(page.getByText("Calidad del número: Regular")).toHaveCount(0);
  await foto(page, "19-agente");
});

test("consola: la pestaña «Recordatorios» de una empresa, solo lectura", async ({ page }) => {
  await page.goto(`/empresas/${ID_EMPRESA_FALSA}/seguimientos`);
  await expect(page.getByRole("heading", { name: "Recordatorios", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pestañas de la empresa" }).getByRole("link", { name: "Recordatorios" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Solo lectura: la empresa la cambia desde su panel.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Cancelar|Guardar/ })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Buscar" }).fill("0037");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=0037/);
  await expect(page.getByText(/\+595 ••• ••0037/).first()).toBeVisible();
  await foto(page, "18-consola");
});
