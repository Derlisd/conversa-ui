import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

/**
 * La pantalla "Hoy" contra la API y la base de verdad (Task 8).
 *
 * Siembra TRES empresas propias directamente en la base (no hay endpoint para
 * crear mensajes ni entregas) y verifica lo que la tesis del diseño promete: los
 * problemas aparecen arriba, **con su botón**, y el botón lleva adonde dice.
 *
 *   A — 43 de 50 mensajes (86% del techo)      -> alerta media "Ampliar techo"
 *   B — una entrega RENDIDA hoy                -> alerta alta  "Ver entregas"
 *   C — techo 0 (ILIMITADO) con 3 mensajes     -> NINGUNA alerta, dice "sin techo"
 *
 * C es el Review Focus 3 de punta a punta: leer el 0 al revés la pintaría de rojo.
 *
 * Limpieza **acotada**: los ids de las empresas que ESTE spec crea van en un
 * array y es lo único que se borra, por esos ids. Nunca un patrón por nombre o
 * por slug, nunca algo que pueda alcanzar datos ajenos.
 *
 * Hace 0 logins: la sesión es la del `globalSetup`.
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", "conversa-postgres-1", "psql", "-U", "conversa", "-d", "conversa", "-v", "ON_ERROR_STOP=1", "-tA"],
    { input: sql, encoding: "utf8", timeout: 30_000 },
  );
}

const empresa = (clave: string) => ({
  id: randomUUID(),
  nombre: `E2E Hoy ${clave} ${SUFIJO}`,
  slug: `e2e-hoy-${clave.toLowerCase()}-${SUFIJO}`,
});
const A = empresa("Techo");
const B = empresa("Entregas");
const C = empresa("Ilimitada");

function sembrarEmpresa(e: { id: string; nombre: string; slug: string }, techo: number, mensajes: number) {
  creadas.push(e.id); // ANTES de insertar: si el insert falla a medias, el cleanup igual lo busca
  const canal = randomUUID();
  const contacto = randomUUID();
  const conversacion = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO tenants (id, nombre, slug, ruc, techo_mensual) VALUES ('${e.id}', '${e.nombre}', '${e.slug}', '80000001-9', ${techo});
    INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas)
      VALUES ('${canal}', '${e.id}', 'WHATSAPP', 'META_CLOUD', 'e2e-hoy-${SUFIJO}-${e.id.slice(0, 4)}', 'no-es-una-credencial');
    INSERT INTO contactos (id, tenant_id, telefono_e164) VALUES ('${contacto}', '${e.id}', '+595981${Math.floor(100000 + Math.random() * 899999)}');
    INSERT INTO conversaciones (id, tenant_id, canal_id, contacto_id) VALUES ('${conversacion}', '${e.id}', '${canal}', '${contacto}');
    INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha)
      SELECT '${e.id}', '${conversacion}', 'SALIENTE', 'TEXTO', 'e2e', 'ENVIADO', now() FROM generate_series(1, ${mensajes});
    COMMIT;`);
}

function sembrarEntregaRendida(tenantId: string) {
  const webhook = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
      VALUES ('${webhook}', '${tenantId}', 'http://127.0.0.1:9/e2e-hoy-${SUFIJO}', 'no-es-un-secreto', '{MENSAJE_RECIBIDO}');
    INSERT INTO webhook_entregas (tenant_id, webhook_id, evento, payload, estado, intentos, ultimo_status)
      VALUES ('${tenantId}', '${webhook}', 'MENSAJE_RECIBIDO', '{}', 'RENDIDA', 5, 500);
    COMMIT;`);
}

function limpiar() {
  if (creadas.length === 0) return;
  for (const id of creadas) if (!UUID.test(id)) throw new Error("id de limpieza que no es un UUID");
  const ids = `ARRAY[${creadas.map((id) => `'${id}'`).join(",")}]::uuid[]`;
  psql(`
    BEGIN;
    DELETE FROM webhook_entrega_intentos WHERE entrega_id IN (SELECT id FROM webhook_entregas WHERE tenant_id = ANY(${ids}));
    DELETE FROM webhook_entregas WHERE tenant_id = ANY(${ids});
    DELETE FROM webhooks_salientes WHERE tenant_id = ANY(${ids});
    DELETE FROM mensajes WHERE tenant_id = ANY(${ids});
    DELETE FROM conversaciones WHERE tenant_id = ANY(${ids});
    DELETE FROM contactos WHERE tenant_id = ANY(${ids});
    DELETE FROM canales WHERE tenant_id = ANY(${ids});
    DELETE FROM operador_audit WHERE tenant_objetivo = ANY(${ids});
    DELETE FROM tenants WHERE id = ANY(${ids});
    COMMIT;`);
  const quedan = psql(`SELECT count(*) FROM tenants WHERE id = ANY(${ids});`).trim();
  expect(quedan, "la limpieza dejó empresas de este spec en la base").toBe("0");
}

test.beforeAll(() => {
  sembrarEmpresa(A, 50, 43);
  sembrarEmpresa(B, 0, 0);
  sembrarEntregaRendida(B.id);
  sembrarEmpresa(C, 0, 3);
});
test.afterAll(() => limpiar());

/** El stream tiene que TERMINAR antes de afirmar nada: el título viaja en el primer trozo y el error llega después. */
async function abrirHoy(page: import("@playwright/test").Page) {
  await page.goto("/hoy");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
}

test("el techo al 86% avisa, con su botón, y el botón navega a donde dice", async ({ page }) => {
  await abrirHoy(page);
  const alerta = page.getByRole("listitem").filter({ hasText: A.nombre });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("consumió el 86% de su techo mensual");
  await expect(alerta).toContainText("43 de 50");
  const boton = alerta.getByRole("link", { name: "Ampliar techo" });
  await expect(boton).toHaveAttribute("href", `/consumo?empresa=${A.id}`);
  await boton.click();
  await expect(page).toHaveURL(new RegExp(`/consumo\\?empresa=${A.id}$`));
});

test("una entrega rendida avisa, con su botón, y el botón navega a donde dice", async ({ page }) => {
  await abrirHoy(page);
  const alerta = page.getByRole("listitem").filter({ hasText: B.nombre });
  await expect(alerta).toHaveCount(1);
  await expect(alerta).toContainText("1 entrega se rindió");
  const boton = alerta.getByRole("link", { name: "Ver entregas" });
  await expect(boton).toHaveAttribute("href", `/empresas/${B.id}/entregas`);
  await boton.click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${B.id}/entregas$`));
});

test("el encabezado dice cuántas empresas necesitan algo, y lo grave sale antes que lo medio", async ({ page }) => {
  await abrirHoy(page);
  await expect(page.getByText(/empresas conectadas\. .* que hagas algo\./)).toBeVisible();
  const titulos = await page.getByRole("list", { name: "Necesita tu atención" }).getByRole("listitem").allInnerTexts();
  const iEntregas = titulos.findIndex((t) => t.includes(B.nombre));
  const iTecho = titulos.findIndex((t) => t.includes(A.nombre));
  expect(iEntregas, "la alerta de entregas (alta) no apareció").toBeGreaterThanOrEqual(0);
  expect(iTecho, "la alerta de techo (media) no apareció").toBeGreaterThanOrEqual(0);
  expect(iEntregas).toBeLessThan(iTecho);
});

test("una empresa con techo 0 es ilimitada: sin alerta y la barra dice 'sin techo' (Review Focus 3)", async ({ page }) => {
  await abrirHoy(page);
  await expect(page.getByRole("listitem").filter({ hasText: C.nombre })).toHaveCount(0);
  const fila = page.getByRole("row").filter({ hasText: C.nombre });
  await expect(fila).toContainText("sin techo");
  await expect(fila.getByRole("meter")).toHaveCount(0);
  // Sobre los NÚMEROS, no sobre el texto: ninguna barra de la página puede tener un valor roto.
  const valores = await page.getByRole("meter").evaluateAll((els) => els.map((e) => Number(e.getAttribute("aria-valuenow"))));
  expect(valores.length).toBeGreaterThan(0); // al menos la de A
  for (const v of valores) {
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  }
});

test("la tabla alinea las cifras: tabular-nums y mono en RUC, cifras y fechas (§7)", async ({ page }) => {
  await abrirHoy(page);
  const fila = page.getByRole("row").filter({ hasText: A.nombre });
  const celdas = fila.getByRole("cell");
  const estilo = (i: number) =>
    celdas.nth(i).evaluate((el) => {
      const s = getComputedStyle(el);
      return { numeros: s.fontVariantNumeric, fuente: s.fontFamily, alineado: s.textAlign };
    });
  for (const i of [2, 4]) {
    const e = await estilo(i);
    expect(e.numeros).toContain("tabular-nums");
    expect(e.alineado).toBe("right");
    expect(e.fuente.toLowerCase()).toContain("mono");
  }
  expect((await estilo(5)).fuente.toLowerCase()).toContain("mono"); // la fecha de alta
  const ruc = await fila.getByText("RUC 80000001-9").evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase());
  expect(ruc).toContain("mono");
});

test("sin JavaScript el lienzo no queda en blanco: dice por qué (Ruling P2-H)", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false, storageState: "e2e/.auth/operador.json" });
  try {
    const pagina = await contexto.newPage();
    await pagina.goto(`${baseURL}/hoy`);
    const lienzo = pagina.getByRole("main");
    await expect(lienzo).toContainText("Cargando…");
    // La pista nace oculta y aparece a los 3 s por CSS: sin JS nunca se va a llenar el lienzo.
    await expect(pagina.getByText("necesita JavaScript")).toBeVisible({ timeout: 8_000 });
  } finally {
    await contexto.close();
  }
});
