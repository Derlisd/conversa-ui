import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { cifrarCredenciales, cookieDeSesion, limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarBandeja, sembrarEntrante, type PersonaSembrada } from "./semilla.ts";

/**
 * Instagram y Messenger en la bandeja, a 360 px y en los dos temas. Los canales se siembran directo en la base (no se cargan a
 * mano) con credenciales de mentira: nada sale a Meta.
 *
 * **Sólo corre con `E2E_BANDEJA=1`** y una API desechable con Instagram y Messenger y `META_HUMAN_AGENT_HABILITADO=true`; se corre
 * como `bandeja-conversaciones.spec.ts` (ver su encabezado).
 */
const SUFIJO = randomUUID().slice(0, 8);
const E = nuevaEmpresa(`E2E Redes ${SUFIJO}`, `e2e-redes-${SUFIJO}`);
const creadas: string[] = [];
const emails: string[] = [];
let agente: PersonaSembrada;
const ids = { reciente: randomUUID(), persona: randomUUID(), cerrada: randomUUID() };

test.describe.configure({ mode: "serial" });
test.skip(process.env.E2E_BANDEJA !== "1", "Sólo con E2E_BANDEJA=1 y una API con Instagram y Messenger.");

const numero = () => `${Math.floor(1e14 + Math.random() * 9e14)}`;

function sembrarRed(tipo: "INSTAGRAM" | "MESSENGER", identificador: string): string {
  const id = randomUUID();
  psql(`INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, identificador_externo, meta_pagina_id, credenciales_cifradas)
    VALUES ('${id}', '${E.id}', '${tipo}', 'META_${tipo}', '${identificador}', '${numero()}', '${numero()}', '${cifrarCredenciales({ access_token: "no-es-un-token" })}');`);
  return id;
}

/** Un cliente sin teléfono y sin nombre, con su último mensaje de hace `hace`. */
function sembrarConversacion(id: string, canal: string, red: "ig" | "fb", usuario: string | null, hace: string, texto: string) {
  const contacto = randomUUID();
  psql(`BEGIN;
    INSERT INTO contactos (id, tenant_id, telefono_e164, usuario_red) VALUES ('${contacto}', '${E.id}', '${red}:${numero()}', ${usuario ? `'${usuario}'` : "NULL"});
    INSERT INTO conversaciones (id, tenant_id, canal_id, contacto_id, estado, ultimo_mensaje_en, ultimo_entrante_en)
      VALUES ('${id}', '${E.id}', '${canal}', '${contacto}', 'HUMANO', now() - interval '${hace}', now() - interval '${hace}');
    COMMIT;`);
  sembrarEntrante(E.id, id, texto, hace);
}

test.beforeAll(() => {
  agente = sembrarBandeja(creadas, emails, E, []).agente;
  const instagram = sembrarRed("INSTAGRAM", "@tienda_e2e");
  const messenger = sembrarRed("MESSENGER", "Tienda E2E");
  sembrarConversacion(ids.reciente, instagram, "ig", "ana.e2e", "10 minutes", "Hola por Instagram");
  sembrarConversacion(ids.persona, instagram, "ig", null, "30 hours", "Quedó de ayer");
  sembrarConversacion(ids.cerrada, messenger, "fb", null, "8 days", "Hola por Messenger");
  psql(`INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha, origen_externo, editado_en)
      VALUES ('${E.id}', '${ids.reciente}', 'SALIENTE', 'TEXTO', 'Te contesto desde el teléfono', 'ENVIADO', now() - interval '5 minutes', 'INSTAGRAM', now());
    INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha, borrado_en)
      VALUES ('${E.id}', '${ids.reciente}', 'ENTRANTE', 'TEXTO', NULL, 'ENTREGADO', now() - interval '8 minutes', now());`);
});
test.afterAll(() => {
  limpiar(creadas);
  limpiarPersonas(emails);
});

const abiertos: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(abiertos.splice(0).map((c) => c.close()));
});

for (const tema of ["light", "dark"] as const) {
  test.describe(`tema ${tema}`, () => {
    async function abrir(browser: Browser, conversacion?: string) {
      const contexto = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, colorScheme: tema });
      abiertos.push(contexto);
      await contexto.addCookies([cookieDeSesion({ ...agente, tenantId: E.id })]);
      const page = await contexto.newPage();
      await page.goto(`/bandeja?p=todas${conversacion ? `&c=${conversacion}` : ""}`, { timeout: 90_000 });
      return page;
    }
    const sinDesborde = async (page: Awaited<ReturnType<typeof abrir>>) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    test("las filas dicen el canal y cómo se llama cada cliente", async ({ browser }) => {
      const page = await abrir(browser);
      const lista = page.getByRole("region", { name: "Conversaciones" });
      await expect(lista.getByRole("img", { name: "Instagram" }).first()).toBeVisible();
      await expect(lista.getByRole("img", { name: "Messenger" })).toBeVisible();
      await expect(lista.getByText("Cliente de Messenger")).toBeVisible();
      await expect(lista.getByText("@ana.e2e")).toBeVisible();
      await sinDesborde(page);
    });

    test("el hilo dice lo borrado, lo editado y lo contestado desde la app", async ({ browser }) => {
      const page = await abrir(browser, ids.reciente);
      const hilo = page.getByRole("log", { name: "Mensajes" });
      await expect(hilo.getByText("La persona borró este mensaje")).toBeVisible();
      await expect(hilo.getByText("Editado", { exact: true })).toBeVisible();
      await expect(hilo.getByText("Desde Instagram")).toBeVisible();
      await page.getByRole("textbox", { name: "Mensaje para el cliente" }).fill("ñ".repeat(600));
      await expect(page.getByText("Es largo: va a salir en 2 mensajes.")).toBeVisible();
      await sinDesborde(page);
    });

    test("entre las 24 h y los 7 días escribe una persona; después se cierra y dice por qué", async ({ browser }) => {
      const page = await abrir(browser, ids.persona);
      await expect(page.getByText("se manda solo lo que escribas vos", { exact: false })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Mensaje para el cliente" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Sugerir respuesta" })).toHaveCount(0);
      await sinDesborde(page);

      const cerrada = await abrir(browser, ids.cerrada);
      await expect(cerrada.getByText("Messenger no deja escribirle hasta que vuelva a escribir.", { exact: false })).toBeVisible();
      await expect(cerrada.getByRole("textbox", { name: "Mensaje para el cliente" })).toHaveCount(0);
      await sinDesborde(cerrada);
    });
  });
}
