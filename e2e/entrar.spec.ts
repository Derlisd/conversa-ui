import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { denunciarThrottle } from "./throttle";

/**
 * El login de dos pasos, de verdad. **Es el único spec que entra por la
 * pantalla**: cada login cuesta del presupuesto de throttle de la API (10 por
 * minuto, `@Throttle` de `POST /auth/login`), y el resto de la suite reusa la
 * sesión de `e2e/global-setup.ts`. Cuenta de logins de este archivo: UNO por
 * test, seis en total (+2 del global-setup = 8 de los 10 por minuto: ver su encabezado). Un test nuevo que entre acá
 * tiene que sumarse a esa cuenta.
 *
 * Las personas de los casos "dos empresas", "ADMIN sin es_operador", "AGENTE" y "roles mezclados" las crea el
 * propio spec por HTTP, con la sesión del operador (la del global-setup): el
 * operador sembrado tiene UNA sola membresía y es operador.
 */

test.use({ storageState: { cookies: [], origins: [] } });

const API = process.env.API_URL ?? "http://localhost:3100/api/v1";
const SUFIJO = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;

// Lo que el spec crea, para borrar SÓLO eso al final.
const tenantIds: string[] = [];
const usuarioIds: string[] = [];

type Datos = {
  empresaA: { id: string; nombre: string };
  empresaB: { id: string; nombre: string };
  dosEmpresas: { email: string; password: string };
  agente: { email: string; password: string };
  mezclada: { email: string; password: string };
  empresaC: { id: string; nombre: string };
};
let datos: Datos;

/** El JWT del operador, de la sesión del global-setup. Se queda en Node: no entra en ningún mensaje. */
function tokenDelOperador(): string {
  const estado = JSON.parse(readFileSync("e2e/.auth/operador.json", "utf8")) as {
    cookies: { name: string; value: string }[];
  };
  const cookie = estado.cookies.find((c) => c.name === NOMBRE_COOKIE_SESION);
  if (!cookie) throw new Error("e2e/.auth/operador.json no tiene la cookie de sesión: ¿corrió el global-setup?");
  return cookie.value;
}

async function post<T>(api: APIRequestContext, ruta: string, cuerpo: object): Promise<T> {
  const respuesta = await api.post(ruta, { data: cuerpo });
  // Sin el cuerpo en el mensaje: la alta de persona puede devolver una contraseña.
  expect(respuesta.status(), `POST ${ruta}`).toBe(201);
  return (await respuesta.json()) as T;
}

test.beforeAll(async () => {
  const api = await request.newContext({
    baseURL: `${API}/`,
    extraHTTPHeaders: { Authorization: `Bearer ${tokenDelOperador()}` },
  });
  try {
    const crearEmpresa = async (letra: string) => {
      const nombre = `E2E Entrar ${letra} ${SUFIJO}`;
      const { id } = await post<{ id: string }>(api, "operador/empresas", {
        nombre,
        slug: `e2e-entrar-${letra.toLowerCase()}-${SUFIJO}`,
      });
      tenantIds.push(id);
      return { id, nombre };
    };
    const empresaA = await crearEmpresa("A");
    const empresaB = await crearEmpresa("B");

    const alta = async (email: string, password: string, tenantId: string, rol: "ADMIN" | "AGENTE" = "ADMIN") => {
      const { usuario_id } = await post<{ usuario_id: string }>(api, `operador/empresas/${tenantId}/personas`, {
        email,
        password,
        rol,
      });
      if (!usuarioIds.includes(usuario_id)) usuarioIds.push(usuario_id);
    };

    const dosEmpresas = { email: `e2e-dos-${SUFIJO}@example.com`, password: randomBytes(12).toString("hex") };
    // El mismo email en las dos empresas: la misma persona con dos membresías.
    await alta(dosEmpresas.email, dosEmpresas.password, empresaA.id);
    await alta(dosEmpresas.email, dosEmpresas.password, empresaB.id);

    // El AGENTE: entra a la bandeja; el panel le responde 403 (/sin-acceso).
    const agente = { email: `e2e-agente-${SUFIJO}@example.com`, password: randomBytes(12).toString("hex") };
    await alta(agente.email, agente.password, empresaA.id, "AGENTE");

    // ADMIN en A y B, AGENTE en C: el selector ofrece las tres.
    const empresaC = await crearEmpresa("C");
    const mezclada = { email: `e2e-mezcla-${SUFIJO}@example.com`, password: randomBytes(12).toString("hex") };
    await alta(mezclada.email, mezclada.password, empresaA.id);
    await alta(mezclada.email, mezclada.password, empresaB.id);
    await alta(mezclada.email, mezclada.password, empresaC.id, "AGENTE");

    datos = { empresaA, empresaB, dosEmpresas, agente, mezclada, empresaC };
  } finally {
    await api.dispose();
  }
});

/**
 * Borra lo que el spec creó, y sólo eso: los ids salen de las respuestas de la
 * API, se validan como UUID antes de armar el SQL y el `WHERE` es siempre por
 * esos ids. La API de operador no tiene baja de empresas ni de personas, así
 * que se borra directo en el contenedor (`docker exec`, que no lo reinicia).
 */
test.afterAll(() => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (![...tenantIds, ...usuarioIds].every((id) => uuid.test(id))) {
    throw new Error("Un id creado por el spec no es un UUID: no se arma ningún DELETE con eso.");
  }
  const lista = (ids: string[]) => ids.map((id) => `'${id}'`).join(",") || "NULL";
  const sql = [
    `DELETE FROM operador_audit WHERE tenant_objetivo IN (${lista(tenantIds)}) OR usuario_id IN (${lista(usuarioIds)})`,
    `DELETE FROM membresias WHERE tenant_id IN (${lista(tenantIds)}) OR usuario_id IN (${lista(usuarioIds)})`,
    `DELETE FROM usuarios WHERE id IN (${lista(usuarioIds)})`,
    `DELETE FROM tenants WHERE id IN (${lista(tenantIds)})`,
  ].join("; ");
  execFileSync(
    "docker",
    ["exec", "conversa-postgres-1", "psql", "-U", "conversa", "-d", "conversa", "-v", "ON_ERROR_STOP=1", "-c", sql],
    { stdio: "pipe" },
  );
});

// Si un test falla porque la ventana de throttle está agotada, que el rojo lo diga.
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) await denunciarThrottle(page);
});

async function llenar(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** El `tenant_id` del JWT de la sesión del contexto. Se decodifica en Node, no en la página. */
async function tenantDeLaSesion(context: import("@playwright/test").BrowserContext): Promise<string> {
  const cookie = (await context.cookies()).find((c) => c.name === NOMBRE_COOKIE_SESION);
  expect(cookie, "no quedó cookie de sesión").toBeDefined();
  return JSON.parse(Buffer.from(cookie!.value.split(".")[1], "base64url").toString("utf8")).tenant_id;
}

test("con email y contraseña del operador entra y llega a Hoy", async ({ page }) => {
  const email = process.env.E2E_OPERADOR_EMAIL;
  const password = process.env.E2E_OPERADOR_PASSWORD;
  test.skip(!email || !password, "faltan E2E_OPERADOR_EMAIL / E2E_OPERADOR_PASSWORD");

  await llenar(page, email!, password!);
  // Una sola membresía: entra directo, sin pantalla de elegir (§11.2).
  await expect(page).toHaveURL(/\/hoy$/);
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();

  // El riel: seis secciones; ni Plantillas ni Canales (anti-objetivo §5, ruling P2-K).
  const riel = page.getByRole("navigation", { name: "Secciones" });
  for (const nombre of ["Hoy", "Empresas", "Consumo", "Costos", "Operadores", "Tu cuenta"]) {
    await expect(riel.getByRole("link", { name: nombre })).toBeVisible();
  }
  await expect(riel.getByRole("link")).toHaveCount(6);
  await expect(riel.getByRole("link", { name: "Hoy" })).toHaveAttribute("aria-current", "page");
});

test("con contraseña equivocada muestra el error y no navega", async ({ page }) => {
  await llenar(page, datos.dosEmpresas.email, `${datos.dosEmpresas.password}-mala`);

  // El `alert` del route announcer de Next también existe: se acota por el texto.
  const error = page.getByRole("alert").filter({ hasText: "contraseña" });
  await expect(error).toHaveText("El email o la contraseña no son correctos.");
  await expect(page).toHaveURL(/\/entrar$/);
  // Nunca el cuerpo crudo de la API.
  expect(await error.innerText()).not.toMatch(/statusCode|Unauthorized|Credenciales inválidas|\{/);
  // El email se conserva; la contraseña no.
  await expect(page.getByLabel("Email")).toHaveValue(datos.dosEmpresas.email);
  await expect(page.getByLabel("Contraseña")).toHaveValue("");
});

test("una persona con dos empresas elige entre las dos", async ({ page, context }) => {
  await llenar(page, datos.dosEmpresas.email, datos.dosEmpresas.password);

  await expect(page.getByRole("heading", { name: "Elegí una empresa" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(datos.empresaA.nombre) })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(datos.empresaB.nombre) })).toBeVisible();
  // Todavía no hay sesión: no se entra hasta elegir.
  expect((await context.cookies()).some((c) => c.name === NOMBRE_COOKIE_SESION)).toBe(false);

  await page.getByRole("button", { name: new RegExp(datos.empresaB.nombre) }).click();

  // No es operadora, así que aterriza en el panel; lo que importa acá es
  // que la sesión quedó en la empresa que se eligió, la segunda.
  await expect(page).toHaveURL(/\/mi-empresa$/);
  await expect(page.getByRole("heading", { name: datos.empresaB.nombre, level: 1 })).toBeVisible();
  expect(await tenantDeLaSesion(context)).toBe(datos.empresaB.id);
});

test.describe("una ADMIN sin es_operador, con la sesión del global-setup (que ya afirmó que entra al panel)", () => {
  test.use({ storageState: "e2e/.auth/admin.json" });

  test("escribir /hoy a mano termina en el panel de su empresa, no en una pantalla vacía", async ({ page }) => {
    // P2-G de verdad: con sesión viva y sin es_operador, /hoy da 404 de colección y la consola manda al panel.
    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/mi-empresa$/);
    // Las DOS mitades: el riel del operador no está, y el del panel sí. Sin la segunda, el día que el panel pierda su
    // navegación este test seguiría verde y diría que todo está bien (el panel volvió a ser un viaje de ida).
    await expect(page.getByRole("navigation", { name: "Secciones" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Panel de tu empresa" })).toBeVisible();
  });

  test("ofrece salir: tira la cookie y vuelve al primer paso", async ({ page, context }) => {
    await page.goto("/mi-empresa");
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    expect((await context.cookies()).some((c) => c.name === NOMBRE_COOKIE_SESION)).toBe(false);
  });
});

test("un AGENTE entra a la bandeja, el panel le dice que no y /sin-acceso lo explica con palabras", async ({ page, context }) => {
  await llenar(page, datos.agente.email, datos.agente.password);

  await expect(page).toHaveURL(/\/bandeja$/);

  // El panel no es suyo: escribirlo a mano lleva a la explicación.
  await page.goto("/mi-empresa");
  await expect(page).toHaveURL(/\/sin-acceso$/);
  await expect(page.getByRole("heading", { name: "Tu cuenta no tiene acceso al panel de tu empresa" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Secciones" })).toHaveCount(0);

  // Escribir el panel a mano vuelve a la explicación: el 403 de la API, no un claim del JWT.
  await page.goto("/mi-empresa");
  await expect(page).toHaveURL(/\/sin-acceso$/);
  // Y la consola: /hoy -> 404 de la colección -> panel -> 403 -> explicación.
  await page.goto("/hoy");
  await expect(page).toHaveURL(/\/sin-acceso$/);

  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  expect((await context.cookies()).some((c) => c.name === NOMBRE_COOKIE_SESION)).toBe(false);
});

test("el selector del login ofrece también las empresas donde la persona es AGENTE", async ({ page }) => {
  await llenar(page, datos.mezclada.email, datos.mezclada.password);

  await expect(page.getByRole("heading", { name: "Elegí una empresa" })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(datos.empresaA.nombre) })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(datos.empresaB.nombre) })).toBeVisible();
  // La de AGENTE lleva a la bandeja de esa empresa.
  await expect(page.getByRole("button", { name: new RegExp(datos.empresaC.nombre) })).toBeVisible();
});

test("el token de selección vencido manda de vuelta al primer paso", async ({ page }) => {
  await llenar(page, datos.dosEmpresas.email, datos.dosEmpresas.password);
  await expect(page.getByRole("heading", { name: "Elegí una empresa" })).toBeVisible();

  // No se puede esperar cinco minutos: se rompe el token en el campo oculto. Para la
  // API es lo mismo que uno vencido: passport-jwt da el mismo 401 para un token
  // malformado y uno vencido, antes de `validate`. Esto ejercita la rama real de la
  // consola; que el token DURE cinco minutos es del `expiresIn` y de los tests de la API.
  await page.locator('input[name="token_seleccion"]').evaluate((el: HTMLInputElement) => (el.value = "vencido"));
  await page.getByRole("button", { name: new RegExp(datos.empresaA.nombre) }).click();

  await expect(page).toHaveURL(/\/entrar\?aviso=vencido$/);
  await expect(page.getByRole("alert").filter({ hasText: "venció" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
});

test("un aviso fabricado no tira la pantalla de entrar ni muestra texto de la URL", async ({ page }) => {
  // Sin login: no gasta del presupuesto de throttle.
  // `toString`/`constructor`/`valueOf`/`__proto__` SÍ existen en cualquier objeto: sin
  // `Object.hasOwn` en `app/entrar/page.tsx`, una función o un objeto llega como hijo a
  // un Client Component y la pantalla de login entera cae (error RSC #441, también en
  // producción). Una URL anónima no puede voltear la puerta de entrada.
  for (const aviso of ["toString", "constructor", "valueOf", "__proto__", encodeURIComponent("Llamá al 0800-ESTAFA")]) {
    const errores: string[] = [];
    page.on("pageerror", (e) => errores.push(e.message));
    await page.goto(`/entrar?aviso=${aviso}`);
    await expect(page.getByRole("alert").filter({ hasText: /./ }), aviso).toHaveCount(0);
    const entrar = page.getByRole("button", { name: "Entrar" });
    await expect(entrar, aviso).toBeVisible();
    // El heading viaja en el primer trozo del stream y el error en el siguiente:
    // sin esta espera, la aserción de arriba le gana la carrera al error boundary.
    await page.waitForTimeout(1000);
    await expect(entrar, `${aviso} (tras el stream)`).toBeVisible();
    expect(errores, `${aviso}: errores en la página`).toEqual([]);
    page.removeAllListeners("pageerror");
  }
});
