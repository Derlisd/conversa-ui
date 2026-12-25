import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { cookieDeSesion, limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarEmpresa, sembrarPersona } from "./semilla.ts";

/**
 * Enviar antes de que cargue la página (un POST común): la respuesta tiene que TERMINAR y traer el resultado. Ya falló una vez
 * quedando abierta para siempre, con la llave creada y el secreto sin mostrar.
 *
 * Ningún matcher corre con un secreto a la vista (el contexto de error de Playwright lo escribiría en disco): se juntan datos sueltos,
 * se SALE de la página y recién ahí se afirma. El valor del secreto no se lee. Sesión firmada con `cookieDeSesion`: 0 logins.
 * Pensado para `next dev`: con `next start` el resultado de un envío sin hidratar no se muestra.
 */
const S = randomUUID().slice(0, 8);
const creadas: string[] = [];
const emails: string[] = [];
const E = nuevaEmpresa(`E2E SinJs ${S}`, `e2e-sinjs-${S}`);
const admin = `e2e-sinjs-${S}@example.com`;
const invitada = `e2e-sinjs-invitada-${S}@example.com`;
let usuarioId = "";

test.beforeAll(() => {
  sembrarEmpresa(creadas, E, 0, 0);
  sembrarPersona(emails, admin, E.id, "ADMIN");
  emails.push(invitada);
  usuarioId = psql(`SELECT id FROM usuarios WHERE email = '${admin}';`).trim();
});
test.afterAll(() => {
  limpiar(creadas);
  limpiarPersonas(emails);
});

const cuenta = (sql: string) => psql(sql).trim();

async function enviarSinJs(browser: Browser, baseURL: string, ruta: string, llenar: (page: Page) => Promise<void>) {
  const contexto = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: E.id })]);
    const page = await contexto.newPage();
    await page.route("**/_next/static/**/*.js", (r) => r.abort());
    // La primera visita compila la página.
    await page.goto(ruta, { timeout: 90_000 });
    // Que termine significa que el cuerpo de la respuesta se cerró, no que llegó el 200.
    const fin = page.waitForEvent("requestfinished", { predicate: (r) => r.method() === "POST", timeout: 20_000 }).then(() => true, () => false);
    await llenar(page);
    const termino = await fin;
    const completa = termino && (await page.waitForLoadState("load", { timeout: 10_000 }).then(() => true, () => false));
    // El trozo que llega por streaming se muestra un instante después del `load`: se espera, sin matcher.
    const caja = page.locator("[data-secreto]").filter({ visible: true });
    if (termino) await caja.waitFor({ timeout: 10_000 }).catch(() => {});
    const secretos = await caja.count();
    await page.goto("about:blank");
    return { completa, secretos };
  } finally {
    await contexto.close();
  }
}
const visible = (page: Page, etiqueta: string) => page.getByLabel(etiqueta, { exact: true }).filter({ visible: true });
const enviar = (page: Page, boton: string) => page.getByRole("button", { name: boton }).filter({ visible: true }).click({ noWaitAfter: true });

test("crear una llave sin JavaScript: la respuesta termina y muestra el secreto", async ({ browser, baseURL }) => {
  const r = await enviarSinJs(browser, baseURL!, "/llaves", async (page) => {
    await visible(page, "Nombre").fill("Sin JavaScript");
    await page.getByLabel("Enviar mensajes").filter({ visible: true }).check();
    await page.getByLabel("WhatsApp").filter({ visible: true }).check();
    await enviar(page, "Crear llave");
  });
  expect(cuenta(`SELECT count(*) FROM api_keys WHERE tenant_id = '${E.id}';`)).toBe("1");
  expect(r).toEqual({ completa: true, secretos: 1 });
});

test("registrar un webhook sin JavaScript: la respuesta termina y muestra el secreto", async ({ browser, baseURL }) => {
  const r = await enviarSinJs(browser, baseURL!, "/webhooks", async (page) => {
    await visible(page, "URL").fill(`https://example.com/sinjs-${S}`);
    await page.getByRole("checkbox").filter({ visible: true }).first().check();
    await enviar(page, "Registrar endpoint");
  });
  expect(cuenta(`SELECT count(*) FROM webhooks_salientes WHERE tenant_id = '${E.id}';`)).toBe("1");
  expect(r).toEqual({ completa: true, secretos: 1 });
});

test("invitar a una persona sin JavaScript: la respuesta termina y muestra su contraseña", async ({ browser, baseURL }) => {
  const r = await enviarSinJs(browser, baseURL!, "/equipo", async (page) => {
    await page.getByLabel(/^Email/).filter({ visible: true }).fill(invitada);
    await enviar(page, "Invitar persona");
  });
  expect(cuenta(`SELECT count(*) FROM usuarios WHERE email = '${invitada}';`)).toBe("1");
  expect(r).toEqual({ completa: true, secretos: 1 });
});
