import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, request, test } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { limpiar, limpiarPersonas, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";
import { esperarHidratacion, javascriptLento } from "./sin-hidratar.ts";
import { denunciarThrottle } from "./throttle";

/**
 * Lo que se escribe antes de que la página termine de cargar no se pierde: sigue ahí después de tocar otro campo, se guarda así y los
 * interruptores no quedan al revés. JavaScript lento; se comprueba en la base. Sesión del operador, salvo la prueba del ingreso,
 * que gasta UN login.
 */
const S = randomUUID().slice(0, 8);
const creadas: string[] = [];
const emails: string[] = [];
const E = nuevaEmpresa(`E2E Escrito ${S}`, `e2e-escrito-${S}`);

// Los `expect.soft` esperan su plazo cada uno: con fallas, los 30 s por defecto cortan antes de mostrar todo.
test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  sembrarEmpresa(creadas, E, 0, 0);
  psql(`INSERT INTO costos_config (tenant_id, control, origen_condiciones, cupo_respuestas, precio_extra, moneda_extra, permite_extra, tope_extra_holding, funciones, si_clave_falla)
        VALUES ('${E.id}', 'REGISTROS', 'MANUAL', 100, 0.5, 'USD', true, 50, ARRAY['BOT','RESUMEN'], 'DERIVAR');`);
  psql(`INSERT INTO bot_config (tenant_id, activo, informacion, instrucciones, horario, max_pedidos_24h, max_fotos)
        VALUES ('${E.id}', true, 'Información guardada', '', '{"lun":[{"desde":"08:00","hasta":"17:00"}]}', 3, 5);`);
});
test.afterAll(() => {
  limpiar(creadas);
  limpiarPersonas(emails);
});

const campo = (sql: string) => psql(sql).trim();

test("condiciones de una empresa: números, casillas y opciones cambiados antes de cargar se guardan así", async ({ page }) => {
  await javascriptLento(page);
  await page.goto(`/empresas/${E.id}/costos`, { waitUntil: "commit", timeout: 90_000 });
  const visible = (etiqueta: string | RegExp) => page.getByLabel(etiqueta, { exact: typeof etiqueta === "string" }).filter({ visible: true });
  const cupo = visible("Respuestas incluidas por mes");
  const tope = visible("Máximo de respuestas extra (holding)");
  const precio = visible("Precio de cada respuesta extra");
  const extra = visible(/^Permitir que la empresa use respuestas extra/);
  const bot = visible("Respuestas del bot");
  const copiloto = visible("Copiloto");
  const seguirConNovasis = visible(/^Seguir con la IA de Novasis/);
  await cupo.fill("1200");
  await tope.fill("75");
  await precio.fill("0,75");
  await extra.uncheck();
  await bot.uncheck();
  await copiloto.check();
  await seguirConNovasis.check();
  const guardar = page.getByRole("button", { name: "Guardar condiciones" }).filter({ visible: true });
  await esperarHidratacion(guardar);

  // Otro campo, ya hidratado: el formulario se vuelve a dibujar.
  await visible("Techo interno de gasto en IA por mes (US$)").fill("30,5");
  await expect.soft(cupo).toHaveValue("1200");
  await expect.soft(tope).toHaveValue("75");
  await expect.soft(precio).toHaveValue("0,75");
  await expect.soft(extra).not.toBeChecked();
  await expect.soft(bot).not.toBeChecked();
  await expect.soft(visible("Resúmenes")).toBeChecked();
  await expect.soft(copiloto).toBeChecked();
  await expect.soft(seguirConNovasis).toBeChecked();

  await guardar.click();
  await expect(page.getByText("Guardamos las condiciones.")).toBeVisible();
  expect.soft(
    campo(`SELECT cupo_respuestas, tope_extra_holding, precio_extra::float, permite_extra, array_to_string(ARRAY(SELECT unnest(funciones) ORDER BY 1), ','), si_clave_falla, techo FROM costos_config,
           LATERAL (SELECT techo_inferencia_usd::float AS techo FROM bot_config WHERE bot_config.tenant_id = costos_config.tenant_id) b WHERE costos_config.tenant_id = '${E.id}';`),
  ).toBe("1200|75|0.75|f|COPILOTO,RESUMEN|EXTRA_NOVASIS|30.5");
});

test("el bot: un texto guardado no se deja cambiar hasta cargar; lo demás escrito antes se guarda y los interruptores no quedan al revés", async ({ page }) => {
  await javascriptLento(page);
  await page.goto(`/empresas/${E.id}/bot`, { waitUntil: "commit", timeout: 90_000 });
  const informacion = page.getByRole("textbox", { name: "Información del negocio" });
  const instrucciones = page.getByRole("textbox", { name: "Instrucciones para el bot" });
  const tope = page.getByRole("spinbutton", { name: "Pedidos por cliente en 24 horas" });
  const fotos = page.getByRole("spinbutton", { name: "Fotos de productos por respuesta" });
  const desde = page.getByLabel("Lunes, desde").filter({ visible: true });
  // Con texto guardado es solo lectura hasta cargar (React lo repondría): teclear no lo cambia. El vacío se escribe desde el principio.
  await expect(informacion).not.toBeEditable();
  await informacion.pressSequentially("no entra");
  await expect(informacion).toHaveValue("Información guardada");
  await instrucciones.fill("Escrito antes de cargar");
  await tope.fill("9");
  await fotos.fill("2");
  await desde.fill("09:30");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  await esperarHidratacion(guardar);

  const activo = page.getByRole("switch", { name: "Bot activo" });
  const abiertos = page.getByRole("switch", { name: "Abierto" });
  const cedula = page.getByRole("switch", { name: "Pedir la cédula a todos" });
  await expect.soft(activo).toBeChecked();
  await expect.soft(abiertos.first()).toBeChecked();
  await expect.soft(abiertos.last()).not.toBeChecked();
  await expect.soft(cedula).not.toBeChecked();
  await cedula.click();
  await expect.soft(cedula).toBeChecked();
  await expect.soft(instrucciones).toHaveValue("Escrito antes de cargar");
  await expect.soft(informacion).toHaveValue("Información guardada");
  await informacion.fill("Escrito ya cargada");
  await expect.soft(tope).toHaveValue("9");
  await expect.soft(fotos).toHaveValue("2");
  await expect.soft(desde).toHaveValue("09:30");

  await guardar.click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  expect.soft(
    campo(`SELECT activo, informacion, instrucciones, max_pedidos_24h, max_fotos, horario->'lun'->0->>'desde', coalesce(jsonb_array_length(horario->'dom'), 0), datos_cliente->>'cedula'
           FROM bot_config WHERE tenant_id = '${E.id}';`),
  ).toBe("t|Escrito ya cargada|Escrito antes de cargar|9|2|09:30|0|true");
});

test("el ingreso: email y contraseña escritos antes de cargar sirven para entrar", async ({ browser, baseURL }) => {
  const email = `e2e-escrito-${S}@example.com`;
  const password = randomBytes(12).toString("hex");
  emails.push(email);
  const token = (JSON.parse(readFileSync("e2e/.auth/operador.json", "utf8")) as { cookies: { name: string; value: string }[] }).cookies.find((c) => c.name === NOMBRE_COOKIE_SESION)!.value;
  const api = await request.newContext({ baseURL: `${process.env.API_URL ?? "http://localhost:3100/api/v1"}/`, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
  // Sin el cuerpo en el mensaje: la alta de persona puede devolver una contraseña.
  const alta = await api.post(`operador/empresas/${E.id}/personas`, { data: { email, password, rol: "ADMIN" } });
  await api.dispose();
  expect(alta.status(), "alta de la persona de prueba").toBe(201);

  const contexto = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    const page = await contexto.newPage();
    await javascriptLento(page);
    await page.goto("/entrar", { waitUntil: "commit", timeout: 90_000 });
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(password);
    const entrar = page.getByRole("button", { name: "Entrar" });
    await esperarHidratacion(entrar);
    // Se toca un campo ya hidratado y lo escrito en los dos sigue.
    await page.getByLabel("Email").press("End");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    // Sin `toHaveValue`: un fallo imprimiría la contraseña.
    expect((await page.getByLabel("Contraseña").inputValue()) === password, "la contraseña sigue escrita").toBe(true);
    await entrar.click();
    try {
      await expect(page).toHaveURL(/\/mi-empresa$/, { timeout: 60_000 });
    } catch (error) {
      await denunciarThrottle(page);
      throw error;
    }
  } finally {
    await contexto.close();
  }
});
