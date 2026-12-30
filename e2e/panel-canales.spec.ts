import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { psql } from "./semilla.ts";
import { bloquearJs, noSeEnvia } from "./sin-hidratar.ts";

/**
 * La pantalla de canales del panel contra la API y la base de verdad (Task 8). Sesión del ADMIN del global-setup:
 * **0 logins**. Siembra canales EN SU EMPRESA (no toca su techo: ruling P4-I) y los borra POR ID.
 *
 * Tests seriales: el de la renovación exitosa cambia el contenido cifrado del canal que los otros no miran, pero se
 * corre el archivo entero. Valores de credencial: UUID por corrida, nunca en un matcher mientras están en pantalla.
 */
test.use({ storageState: "e2e/.auth/admin.json" });
test.describe.configure({ mode: "serial" });

const { tenantId } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { tenantId: string };
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tenantId)) throw new Error("admin-datos.json: tenantId que no es un UUID");

const S = randomUUID().slice(0, 8);
const id = { sano: randomUUID(), rancio: randomUUID(), caido: randomUUID(), email: randomUUID(), plataforma: randomUUID(), sms: randomUUID(), evo: randomUUID() };
const ident = { sano: `sano-${S}`, rancio: `rancio-${S}`, caido: `caido-${S}`, email: `email-${S}`, plataforma: `plat-${S}`, sms: `sms-${S}`, evo: `evo-${S}` };
const SECRETOS = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const [TOKEN, , SID, AUTH, DESDE] = SECRETOS;

function canal(i: string, identificador: string, tipo: string, proveedor: string, estado: string | null, hace: string, modo = "TENANT") {
  const medido = estado ? `'${estado}', now() - interval '${hace}', now() - interval '${hace}'` : "NULL, NULL, NULL";
  return `INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas, credencial_modo, ultimo_chequeo, ultimo_chequeo_en, ultimo_chequeo_cambio_en)
    VALUES ('${i}', '${tenantId}', '${tipo}', '${proveedor}', '${identificador}', 'no-es-una-credencial', '${modo}', ${medido});`;
}

test.beforeAll(() => {
  psql(
    [
      canal(id.sano, ident.sano, "WHATSAPP", "META_CLOUD", "CONECTADO", "1 minute"),
      canal(id.rancio, ident.rancio, "WHATSAPP", "META_CLOUD", "CONECTADO", "1 day"),
      canal(id.caido, ident.caido, "WHATSAPP", "META_CLOUD", "DESCONECTADO", "1 minute"),
      canal(id.email, ident.email, "EMAIL", "SMTP", null, "0 minute"),
      canal(id.plataforma, ident.plataforma, "WHATSAPP", "META_CLOUD", "CONECTADO", "1 minute", "PLATAFORMA"),
      canal(id.sms, ident.sms, "SMS", "TWILIO_SMS", "CONECTADO", "1 minute"),
      canal(id.evo, ident.evo, "WHATSAPP", "EVOLUTION_BAILEYS", "CONECTADO", "1 minute"),
    ].join("\n"),
  );
});
test.afterAll(() => {
  psql(`DELETE FROM canales WHERE tenant_id = '${tenantId}' AND id IN (${Object.values(id).map((x) => `'${x}'`).join(",")});`);
});

const ficha = (page: Page, identificador: string) => page.getByRole("listitem").filter({ hasText: identificador });
const cifrado = (canalId: string) => psql(`SELECT credenciales_cifradas FROM canales WHERE id = '${canalId}';`).trim();

test("lista los canales de la empresa con su chip de estado", async ({ page }) => {
  await page.goto("/canales");
  await expect(page.getByRole("heading", { name: "Canales", level: 1 })).toBeVisible();
  await expect(ficha(page, ident.sano)).toContainText("conectado");
  await expect(ficha(page, ident.caido)).toContainText("desconectado, según el proveedor");
  await expect(ficha(page, ident.caido)).toContainText("! WA");
});

test("un canal con la medición rancia NO se lee como sano", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.rancio);
  await expect(f).toContainText("medición vencida: no se puede saber");
  await expect(f).toContainText("? WA");
  await expect(f).not.toContainText("(conectado)");
});

test("el rancio no lleva el color de sano; el sano sí", async ({ page }) => {
  await page.goto("/canales");
  const color = (identificador: string) => ficha(page, identificador).locator("span[title^='WhatsApp']").evaluate((e) => getComputedStyle(e).color);
  const bien = await page.evaluate(() => {
    const t = document.createElement("i");
    t.style.color = "var(--bien)";
    document.body.append(t);
    return getComputedStyle(t).color;
  });
  expect(await color(ident.sano)).toBe(bien);
  expect(await color(ident.rancio)).not.toBe(bien);
});

test("un canal de email dice a quién escribirle y no ofrece renovar", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.email);
  await expect(f).toContainText("las renueva el equipo de Novasis Conecta");
  await expect(f).toContainText("Servidor");
  await expect(f.getByText("Renovar credenciales")).toHaveCount(0);
});

test("un canal de Evolution tampoco ofrece renovar", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.evo);
  await expect(f).toContainText("las renueva el equipo de Novasis Conecta");
  await expect(f.getByText("Renovar credenciales")).toHaveCount(0);
});

test("un canal en modo PLATAFORMA dice que sus credenciales las administra Novasis Conecta", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.plataforma);
  await expect(f).toContainText("las administra Novasis Conecta");
  await expect(f.getByText("Renovar credenciales")).toHaveCount(0);
});

test("el formulario de Meta pide las dos claves, dice que se comprueban con Meta y deja conservar el App secret", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.sano);
  await f.getByText("Renovar credenciales").click();
  await expect(f.getByLabel("Access token")).toBeVisible();
  await expect(f.getByLabel("App secret")).toBeVisible();
  await expect(f).toContainText("le preguntamos a Meta");
  await expect(f).toContainText("Dejalo vacío para conservar el actual.");
});

test("el formulario de Twilio pide también el número de origen", async ({ page }) => {
  await page.goto("/canales");
  const f = ficha(page, ident.sms);
  await f.getByText("Renovar credenciales").click();
  await expect(f.getByLabel("Account SID")).toBeVisible();
  await expect(f.getByLabel("Auth token")).toBeVisible();
  await expect(f.getByLabel("Número de origen")).toBeVisible();
});

test("renovar con el formulario vacío no renueva nada y la pantalla lo dice", async ({ page }) => {
  const antes = cifrado(id.sano);
  await page.goto("/canales");
  const f = ficha(page, ident.sano);
  await f.getByText("Renovar credenciales").click();
  await f.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
  await expect(f.getByRole("alert")).toContainText("No se guardó nada");
  await expect(f.getByRole("alert")).toContainText("Access token");
  expect(cifrado(id.sano)).toBe(antes);
});

test("sin el access token tampoco renueva: dice cuál falta y no deja el canal a medias", async ({ page }) => {
  const antes = cifrado(id.sano);
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sano);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("App secret").fill(TOKEN);
    await f.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    await expect(f.getByRole("alert")).toContainText("Access token");
    expect(cifrado(id.sano)).toBe(antes);
  } finally {
    await page.goto("about:blank");
  }
});

test("tras un error el formulario CONSERVA lo escrito: no hay que retipear el token", async ({ page }) => {
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sano);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("App secret").fill(TOKEN);
    await f.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    await f.getByRole("alert").waitFor();
    expect((await f.getByLabel("App secret").inputValue()) === TOKEN).toBe(true);
  } finally {
    await page.goto("about:blank");
  }
});

/**
 * Qué protege cada aserción de fuga (y por qué no hay una del DOM):
 *   - la RESPUESTA de la acción (servidor -> cliente): que el servidor no repita lo escrito, ni en un error. Falla si la
 *     acción mete un valor en lo que devuelve. Se espera la respuesta del POST con `waitForResponse` ANTES de afirmar.
 *   - la URL (cliente): que el envío no ponga las credenciales en la query string. Falla si el `<form>` pierde su `action`.
 * Un `page.content()` sobre el DOM NO se afirma: serializa atributos, no la propiedad `.value` de un input rellenado, así
 * que no podía fallar nunca; y lo que el cliente tiene en sus propios inputs no es una fuga. Que los valores sobreviven al
 * error lo afirma el test de arriba, con `inputValue()`.
 */
test("con los valores EN el formulario, la respuesta de la acción no los lleva de vuelta", async ({ page }) => {
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sano);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("App secret").fill(TOKEN);
    const pedido = page.waitForResponse((r) => r.request().method() === "POST");
    await f.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    const respuesta = await pedido;
    const cuerpo = await respuesta.text();
    // Controles de que el testigo mira algo: el pedido SÍ llevó el token y la respuesta es la de la acción (el error).
    expect((respuesta.request().postData() ?? "").includes(TOKEN)).toBe(true);
    expect(cuerpo.includes("Faltan: Identificador de acceso (Access token)")).toBe(true);
    expect(cuerpo.includes(TOKEN)).toBe(false);
  } finally {
    await page.goto("about:blank");
  }
});

test("el envío no pone las credenciales en la URL, ni siquiera con el valor a la vista", async ({ page }) => {
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sano);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("App secret").fill(TOKEN);
    await f.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    await f.getByRole("alert").waitFor();
    expect(page.url().includes(TOKEN)).toBe(false);
  } finally {
    await page.goto("about:blank");
  }
});

test.describe("sin hidratar (lo que pasa si se intenta enviar antes de que cargue el JavaScript)", () => {
  test("el formulario no se envía: sin POST, el canal intacto y las credenciales fuera de la URL", async ({ page }) => {
    const antes = cifrado(id.sano);
    const envios = await bloquearJs(page);
    try {
      await page.goto("/canales");
      const f = ficha(page, ident.sano);
      await f.getByText("Renovar credenciales").click(); // <details> abre sin hidratar
      await f.getByLabel("App secret").fill(TOKEN);
      await noSeEnvia(page, envios, f.getByRole("button", { name: "Guardar credenciales nuevas" }), f.getByLabel("App secret"));
      expect(page.url().includes(TOKEN)).toBe(false);
      expect(cifrado(id.sano)).toBe(antes);
    } finally {
      await page.goto("about:blank");
    }
  });
});

// Con el canal de SMS: el de Meta se comprueba contra Meta antes de guardar, y acá los valores son inventados.
test("una renovación exitosa vacía el formulario", async ({ page }) => {
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sms);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("Account SID").fill(SID);
    await f.getByLabel("Auth token").fill(TOKEN);
    await f.getByLabel("Número de origen").fill(DESDE);
    await f.getByRole("button", { name: "Reemplazar todas las credenciales" }).click();
    await f.getByRole("status").waitFor();
    expect(await f.getByLabel("Account SID").inputValue()).toBe("");
    expect(await f.getByLabel("Auth token").inputValue()).toBe("");
  } finally {
    await page.goto("about:blank");
  }
});

test("una renovación exitosa lo dice, sin prometer que anda, y el canal cambió de verdad", async ({ page }) => {
  const antes = cifrado(id.sms);
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sms);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("Account SID").fill(SID);
    await f.getByLabel("Auth token").fill(TOKEN);
    await f.getByLabel("Número de origen").fill(DESDE);
    await f.getByRole("button", { name: "Reemplazar todas las credenciales" }).click();
    await f.getByRole("status").waitFor();
    const dicho = await f.getByRole("status").innerText();
    expect(dicho).toContain("Guardamos las credenciales nuevas");
    expect(dicho).toContain("Todavía no sabemos si funcionan");
    const despues = cifrado(id.sms);
    expect(despues).not.toBe(antes);
    expect(despues).not.toContain(TOKEN);
    const html = await page.content();
    expect(SECRETOS.some((s) => html.includes(s))).toBe(false);
  } finally {
    await page.goto("about:blank");
  }
});

test("Twilio se renueva con sus tres claves", async ({ page }) => {
  const antes = cifrado(id.sms);
  try {
    await page.goto("/canales");
    const f = ficha(page, ident.sms);
    await f.getByText("Renovar credenciales").click();
    await f.getByLabel("Account SID").fill(SID);
    await f.getByLabel("Auth token").fill(AUTH);
    await f.getByLabel("Número de origen").fill(DESDE);
    await f.getByRole("button", { name: "Reemplazar todas las credenciales" }).click();
    await f.getByRole("status").waitFor();
    expect(cifrado(id.sms)).not.toBe(antes);
  } finally {
    await page.goto("about:blank");
  }
});
