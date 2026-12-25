import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { cookieDeSesion, limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarEmpresa, sembrarPersona } from "./semilla.ts";
import { bloquearJs, noSeEnvia } from "./sin-hidratar.ts";

/**
 * Un formulario que guarda no se puede enviar antes de que cargue la página: Next contesta ese envío con la página en blanco y una
 * llave recién creada no se llegaba a ver. Con los archivos de JavaScript cortados el botón está deshabilitado y nada sale; con
 * JavaScript LENTO se habilita solo, lo escrito sigue ahí y la llave se ve.
 *
 * Ningún matcher corre con un secreto a la vista (el contexto de error de Playwright lo escribiría en disco): se cuentan cajas, se
 * SALE de la página y recién ahí se afirma. El valor del secreto no se lee. Sesión firmada con `cookieDeSesion`: 0 logins.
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

async function conSesion(browser: Browser, baseURL: string, probar: (page: Page) => Promise<void>) {
  const contexto = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: E.id })]);
    await probar(await contexto.newPage());
  } finally {
    await contexto.close();
  }
}
const visible = (page: Page, etiqueta: string) => page.getByLabel(etiqueta, { exact: true }).filter({ visible: true });
const boton = (page: Page, nombre: string) => page.getByRole("button", { name: nombre }).filter({ visible: true });

test("crear una llave sin JavaScript: el botón está deshabilitado y no se envía nada", async ({ browser, baseURL }) => {
  await conSesion(browser, baseURL!, async (page) => {
    const envios = await bloquearJs(page);
    // La primera visita compila la página.
    await page.goto("/llaves", { timeout: 90_000 });
    await visible(page, "Nombre").fill("Sin JavaScript");
    await page.getByLabel("Enviar mensajes").filter({ visible: true }).check();
    await page.getByLabel("WhatsApp").filter({ visible: true }).check();
    await noSeEnvia(page, envios, boton(page, "Crear llave"), visible(page, "Nombre"));
    expect(cuenta(`SELECT count(*) FROM api_keys WHERE tenant_id = '${E.id}' AND nombre = 'Sin JavaScript';`)).toBe("0");
  });
});

test("registrar un webhook sin JavaScript: el botón está deshabilitado y no se envía nada", async ({ browser, baseURL }) => {
  await conSesion(browser, baseURL!, async (page) => {
    const envios = await bloquearJs(page);
    await page.goto("/webhooks", { timeout: 90_000 });
    await visible(page, "URL").fill(`https://example.com/sinjs-${S}`);
    await page.getByRole("checkbox").filter({ visible: true }).first().check();
    await noSeEnvia(page, envios, boton(page, "Registrar endpoint"), visible(page, "URL"));
    expect(cuenta(`SELECT count(*) FROM webhooks_salientes WHERE tenant_id = '${E.id}';`)).toBe("0");
  });
});

test("invitar a una persona sin JavaScript: el botón está deshabilitado y no se envía nada", async ({ browser, baseURL }) => {
  await conSesion(browser, baseURL!, async (page) => {
    const envios = await bloquearJs(page);
    await page.goto("/equipo", { timeout: 90_000 });
    const email = page.getByLabel(/^Email/).filter({ visible: true });
    await email.fill(invitada);
    await noSeEnvia(page, envios, boton(page, "Invitar persona"), email);
    expect(cuenta(`SELECT count(*) FROM usuarios WHERE email = '${invitada}';`)).toBe("0");
  });
});

/** Abre `/llaves` con JavaScript lento, completa el formulario ANTES de hidratar y espera a que el botón se habilite solo. */
async function llenarAntesDeHidratar(page: Page, nombreDeLlave: string) {
  await page.route("**/_next/static/**/*.js", async (ruta) => {
    await new Promise((r) => setTimeout(r, 2_500));
    await ruta.continue().catch(() => {});
  });
  // `commit`: el `load` espera a los scripts demorados, y lo que se mira es lo que pasa antes.
  await page.goto("/llaves", { waitUntil: "commit", timeout: 90_000 });
  const f = {
    crear: boton(page, "Crear llave"),
    nombre: visible(page, "Nombre"),
    permiso: page.getByLabel("Enviar mensajes").filter({ visible: true }),
    tipo: page.getByLabel("WhatsApp").filter({ visible: true }),
  };
  await f.nombre.fill(nombreDeLlave);
  await f.permiso.check();
  await f.tipo.check();
  await expect(f.crear, "todo esto se escribió antes de hidratar").toBeDisabled();
  await expect(f.crear).toBeEnabled({ timeout: 60_000 });
  await expect(f.nombre).toHaveValue(nombreDeLlave);
  await expect(f.permiso).toBeChecked();
  await expect(f.tipo).toBeChecked();
  return f;
}

test("con JavaScript lento el botón se habilita solo, lo escrito sigue y la llave se ve", async ({ browser, baseURL }) => {
  await conSesion(browser, baseURL!, async (page) => {
    const { crear } = await llenarAntesDeHidratar(page, "Con JavaScript lento");
    const caja = page.locator("[data-secreto]").filter({ visible: true });
    await crear.click();
    await caja.waitFor({ timeout: 30_000 }).catch(() => {});
    const secretos = await caja.count();
    await page.goto("about:blank");
    expect(secretos, "cajas con el secreto").toBe(1);
    expect(cuenta(`SELECT count(*) FROM api_keys WHERE tenant_id = '${E.id}' AND nombre = 'Con JavaScript lento';`)).toBe("1");
  });
});

test("lo escrito antes de cargar no se pierde al seguir completando el formulario", async ({ browser, baseURL }) => {
  await conSesion(browser, baseURL!, async (page) => {
    const { nombre, permiso, tipo } = await llenarAntesDeHidratar(page, "Sigo completando");
    // Un cambio ya hidratado vuelve a pintar el formulario.
    await page.getByRole("checkbox").filter({ visible: true }).nth(1).check();
    await expect.soft(nombre).toHaveValue("Sigo completando");
    await expect.soft(permiso).toBeChecked();
    await expect.soft(tipo).toBeChecked();
  });
});
