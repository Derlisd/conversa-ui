import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, request, test } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { limpiar, limpiarPersonas, psql } from "./semilla.ts";
import { denunciarThrottle } from "./throttle";

/**
 * Deuda 33, de punta a punta: el ADMIN de una empresa SUSPENDIDA entra por la pantalla de login, cae en su panel y lee
 * POR QUÉ no puede hacer nada, en vez de un login que lo rechaza sin explicación. **1 login.**
 *
 * La empresa y la persona son propias de este archivo (las crea el operador por la API, como `entrar.spec.ts`) y se borran
 * por id. No usa la empresa del ADMIN de `admin.json`: suspenderla tiraría con 401 a los specs que corren a la vez con esa sesión.
 */
const API = process.env.API_URL ?? "http://localhost:3100/api/v1";
const SUFIJO = randomUUID().slice(0, 8);
const email = `e2e-suspendida-${SUFIJO}@example.com`;
const password = randomBytes(12).toString("hex");
const nombre = `E2E Suspendida ${SUFIJO}`;
const creadas: string[] = [];

function tokenDelOperador(): string {
  const estado = JSON.parse(readFileSync("e2e/.auth/operador.json", "utf8")) as { cookies: { name: string; value: string }[] };
  const cookie = estado.cookies.find((c) => c.name === NOMBRE_COOKIE_SESION);
  if (!cookie) throw new Error("e2e/.auth/operador.json no tiene la cookie de sesión: ¿corrió el global-setup?");
  return cookie.value;
}

test.beforeAll(async () => {
  const api = await request.newContext({ baseURL: `${API}/`, extraHTTPHeaders: { Authorization: `Bearer ${tokenDelOperador()}` } });
  try {
    const r = await api.post("operador/empresas", { data: { nombre, slug: `e2e-suspendida-${SUFIJO}` } });
    expect(r.status(), "alta de la empresa").toBe(201);
    const { id } = (await r.json()) as { id: string };
    creadas.push(id);
    // Sin el cuerpo en el mensaje: la alta de persona puede devolver una contraseña.
    const p = await api.post(`operador/empresas/${id}/personas`, { data: { email, password, rol: "ADMIN" } });
    expect(p.status(), "alta del ADMIN").toBe(201);
  } finally {
    await api.dispose();
  }
  psql(`UPDATE tenants SET estado = 'SUSPENDIDO' WHERE id = '${creadas[0]}';`);
});

test.afterAll(() => {
  limpiarPersonas([email]);
  limpiar(creadas);
});

test("el ADMIN de una empresa suspendida entra, ve que está suspendida y qué implica, y las demás secciones lo traen de vuelta", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  try {
    // Una sola empresa: entra directo, sin selector. Antes de la deuda 33 el login decía que no tenía empresas.
    await expect(page).toHaveURL(/\/mi-empresa$/, { timeout: 60_000 });
  } catch (error) {
    await denunciarThrottle(page);
    throw error;
  }

  await expect(page.getByRole("heading", { name: nombre, level: 1 })).toBeVisible();
  const aviso = page.getByRole("status").filter({ hasText: "Tu empresa está suspendida." });
  await expect(aviso).toContainText("tus llaves de API no funcionan");
  await expect(aviso).toContainText("sólo podés ver esta pantalla");
  // No ofrece enlaces a secciones que no se abren.
  await expect(page.getByRole("link", { name: "Ver los canales de tu empresa" })).toHaveCount(0);

  // Ir a mano a una sección: la API dice 401 y la consola lo trae al panel, donde está la explicación (no "no pudimos leer").
  for (const seccion of ["/canales", "/llaves", "/hosts", "/webhooks"]) {
    await page.goto(seccion);
    await expect(page, `${seccion} tiene que volver a /mi-empresa`).toHaveURL(/\/mi-empresa$/);
    await expect(aviso).toBeVisible();
  }
  await expect(page.getByText("No pudimos leer los datos de tu empresa")).toHaveCount(0);
});
