import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { cookieDeSesion, limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarEmpresa, sembrarPersona } from "./semilla.ts";
import { bloquearJs, noSeEnvia } from "./sin-hidratar.ts";

/**
 * Dos pestañas del mismo navegador: un formulario abierto con la empresa A y, en la otra, se entra a la B. Guardar en la primera no
 * puede escribir en la B, y lo escrito tiene que seguir ahí. Las sesiones las firma `cookieDeSesion`: **0 logins**. Limpieza acotada a
 * las dos empresas y a las personas del spec.
 */
const S = randomUUID().slice(0, 8);
const creadas: string[] = [];
const emails: string[] = [];
const A = nuevaEmpresa(`E2E Pestana A ${S}`, `e2e-pestana-a-${S}`);
const B = nuevaEmpresa(`E2E Pestana B ${S}`, `e2e-pestana-b-${S}`);
const admin = `e2e-pestana-${S}@example.com`;
const invitada = `e2e-invitada-${S}@example.com`;
let usuarioId = "";

test.beforeAll(() => {
  sembrarEmpresa(creadas, A, 0, 0);
  sembrarEmpresa(creadas, B, 0, 0);
  sembrarPersona(emails, admin, A.id, "ADMIN");
  // Si la invitación llegara a guardarse, la limpieza también la tiene que borrar.
  emails.push(invitada);
  psql(`INSERT INTO membresias (usuario_id, tenant_id, rol) SELECT id, '${B.id}', 'ADMIN' FROM usuarios WHERE email = '${admin}';`);
  usuarioId = psql(`SELECT id FROM usuarios WHERE email = '${admin}';`).trim();
});
test.afterAll(() => {
  limpiar(creadas);
  limpiarPersonas(emails);
});

test("guardar en una pestaña de otra empresa no escribe nada y conserva lo escrito", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: A.id })]);
    const vieja = await contexto.newPage();
    // La primera visita compila la página.
    await vieja.goto("/equipo", { timeout: 90_000 });
    // «Más acciones» recién existe hidratada: antes, el envío sería el POST sin JavaScript.
    await expect(vieja.getByRole("button", { name: `Más acciones (${admin})` }).locator("visible=true")).toBeVisible();
    await vieja.getByLabel(/^Email/).fill(invitada);

    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: B.id })]);
    const nueva = await contexto.newPage();
    await nueva.goto("/mi-empresa", { timeout: 90_000 });
    await expect(nueva.getByRole("heading", { name: B.nombre, level: 1 })).toBeVisible();

    await vieja.getByRole("button", { name: "Invitar persona" }).click();
    await expect(vieja.getByText(/En este navegador se entró con otra empresa/)).toBeVisible();
    await expect(vieja.getByLabel(/^Email/)).toHaveValue(invitada);

    const personas = (id: string) => psql(`SELECT count(*) FROM membresias WHERE tenant_id = '${id}';`).trim();
    expect([personas(A.id), personas(B.id)]).toEqual(["1", "1"]);
    expect(psql(`SELECT count(*) FROM usuarios WHERE email = '${invitada}';`).trim()).toBe("0");

    // Recargada, la pantalla ya es de la B y se puede seguir.
    await vieja.getByRole("button", { name: "Recargar la página" }).click();
    await expect(vieja.getByText(/En este navegador se entró con otra empresa/)).toHaveCount(0);
    await expect(vieja.getByRole("button", { name: `Más acciones (${admin})` }).locator("visible=true")).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("antes de cargar no se envía; forzado el botón, el servidor tampoco escribe, y lo dice", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: A.id })]);
    const vieja = await contexto.newPage();
    // Sin los archivos de JavaScript la página se ve pero no hidrata: el envío es un POST común.
    const envios = await bloquearJs(vieja);
    await vieja.goto("/equipo", { timeout: 90_000 });
    await vieja.getByLabel(/^Email/).fill(invitada);
    await contexto.addCookies([cookieDeSesion({ usuarioId, email: admin, tenantId: B.id })]);
    const boton = vieja.getByRole("button", { name: "Invitar persona" });
    await noSeEnvia(vieja, envios, boton, vieja.getByLabel(/^Email/));
    // La defensa del servidor no depende del botón: habilitado a mano, el envío es un POST común.
    await boton.evaluate((b) => b.removeAttribute("disabled"));
    await boton.click();
    await expect(vieja).toHaveURL(/\/otra-empresa$/);
    await expect(vieja.getByRole("heading", { name: "No guardamos nada" })).toBeVisible();
    expect(psql(`SELECT count(*) FROM usuarios WHERE email = '${invitada}';`).trim()).toBe("0");
  } finally {
    await contexto.close();
  }
});
