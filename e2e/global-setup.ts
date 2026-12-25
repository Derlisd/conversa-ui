import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { chromium, expect, request, type Browser, type FullConfig } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { limpiar, limpiarPersonas, nuevaEmpresa, sembrarEmpresa } from "./semilla.ts";
import { denunciarThrottle } from "./throttle";

/**
 * Entra **una vez**, por la pantalla de verdad, y guarda el estado en
 * `e2e/.auth/operador.json` para que el resto de los specs arranquen ya dentro.
 *
 * `POST /auth/login` tiene `@Throttle({ limit: 10, ttl: 60_000 })`. Si cada
 * spec entrara por su cuenta, la suite pasaría de diez logins por minuto y
 * empezaría a recibir 429 en un spec que no tiene nada que ver con el que
 * gastó el presupuesto. El único que entra de verdad es `e2e/entrar.spec.ts`,
 * porque es lo que prueba.
 *
 * ## Este login NO se puede cachear entre corridas
 *
 * Es tentador (si la ventana de throttle se agota, "reusar el último
 * `operador.json`" parece la salida), pero este login es lo que sostiene la
 * tesis de D-C. `e2e/sesion.spec.ts` afirma que `document.cookie` no ve la
 * cookie, y esa aserción lee la cookie **tal como Playwright la restaura del
 * archivo**: con un `operador.json` viejo, sacarle `httpOnly: true` a
 * `lib/sesion.ts` deja la suite entera en verde (verificado). Sólo muerde
 * porque acá se entra de nuevo, con el código actual, en cada corrida. Si el
 * throttle molesta, se espera un minuto (el error lo dice); no se cachea.
 *
 * Por eso, además, las cuatro opciones de D-C se afirman acá mismo, sobre la
 * cookie recién escrita por `guardarSesion`.
 *
 * Las credenciales salen del entorno (`playwright.config.ts` carga
 * `.env.local`). Este archivo no las imprime ni las escribe en ningún lado.
 */
/**
 * ## Cuántos logins cuesta la suite (LÍMITE: 10 por minuto por IP, `@Throttle` de `POST /auth/login`)
 *
 * Una corrida completa gasta **10**, o sea todo el cupo: 2 de este archivo (el operador y el ADMIN de empresa) + 6 de
 * `e2e/entrar.spec.ts` (el único que entra por la pantalla a propósito) + 1 de `e2e/panel-suspendida.spec.ts` (una
 * empresa suspendida tiene que entrar por la pantalla: es lo que se prueba, y la del `admin.json` no se puede
 * suspender sin tirar a los specs que corren a la vez con esa sesión) + 1 de `e2e/lo-escrito-antes.spec.ts` (ingresar
 * escribiendo antes de cargar). Un login más pone a la suite en el 429, que no se parece en nada a su causa.
 * **No agregues logins: reusá los estados de sesión de acá.**
 *   - operador: `e2e/.auth/operador.json` (es el `storageState` por defecto).
 *   - ADMIN de una empresa: `e2e/.auth/admin.json`; sus datos (empresa, email) en `e2e/.auth/admin-datos.json`.
 *     Usalo con `test.use({ storageState: "e2e/.auth/admin.json" })`. Su empresa tiene techo 100 y 86 mensajes
 *     este mes. Todo spec que lea o cambie ese techo o ese consumo va en `panel-consumo.spec.ts` (un solo archivo serial: dos
 *     archivos corren en workers distintos y se pisarían; ver el porqué ahí).
 */
export default async function globalSetup(config: FullConfig) {
  const email = process.env.E2E_OPERADOR_EMAIL;
  const password = process.env.E2E_OPERADOR_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Faltan E2E_OPERADOR_EMAIL y E2E_OPERADOR_PASSWORD (van en .env.local). Sin ellas la suite no puede entrar.",
    );
  }

  const baseURL = config.projects[0].use.baseURL;
  const navegador = await chromium.launch();
  try {
    const contexto = await navegador.newContext({ baseURL });
    const pagina = await contexto.newPage();
    await pagina.goto("/entrar");
    await pagina.getByLabel("Email").fill(email);
    await pagina.getByLabel("Contraseña").fill(password);
    // Plazos largos A PROPÓSITO: contra un `next dev` FRÍO (arranque nuevo) el login compila `/entrar`, la Server Action y
    // `/hoy` bajo demanda, y con los 30 s de acción por defecto falla sin que nada esté roto. Ver `playwright.config.ts`.
    await pagina.getByRole("button", { name: "Entrar" }).click({ timeout: 120_000 });
    try {
      await expect(
        pagina,
        "El login del operador de prueba no llegó a /hoy: ¿la API de 3100 está arriba y las credenciales son las del seed?",
      ).toHaveURL(/\/hoy$/, { timeout: 60_000 });
    } catch (error) {
      await denunciarThrottle(pagina); // si fue el 429, lanza nombrándolo
      throw error;
    }

    const cookie = (await contexto.cookies()).find((c) => c.name === NOMBRE_COOKIE_SESION);
    expect(cookie, "el login no dejó cookie de sesión").toBeDefined();
    expect(cookie!.httpOnly, "httpOnly").toBe(true);
    expect(cookie!.secure, "secure").toBe(true);
    expect(cookie!.sameSite, "sameSite").toBe("Lax");
    expect(cookie!.path, "path").toBe("/");
    await contexto.storageState({ path: "e2e/.auth/operador.json" });

    return await sembrarAdmin(navegador, baseURL!, cookie!.value);
  } finally {
    await navegador.close();
  }
}

/**
 * El segundo estado de sesión: un `ADMIN` de una empresa que no es operador, con UN login. Lo crea el operador por
 * la API (como `entrar.spec.ts`), entra por la pantalla y debe caer en el panel (eso también es una afirmación).
 * Devuelve el teardown, que borra SÓLO esta empresa y esta persona; si algo falla a medias, limpia y relanza.
 */
async function sembrarAdmin(navegador: Browser, baseURL: string, tokenOperador: string): Promise<() => void> {
  const sufijo = randomUUID().slice(0, 8);
  const empresa = nuevaEmpresa(`E2E Admin ${sufijo}`, `e2e-admin-${sufijo}`);
  const email = `e2e-admin-${sufijo}@example.com`;
  const password = randomBytes(12).toString("hex");
  const creadas: string[] = [];
  const emails: string[] = [];
  const limpiarTodo = () => {
    limpiarPersonas(emails);
    limpiar(creadas);
  };
  try {
    sembrarEmpresa(creadas, empresa, 100, 86);
    emails.push(email);
    const api = await request.newContext({
      baseURL: `${process.env.API_URL ?? "http://localhost:3100/api/v1"}/`,
      extraHTTPHeaders: { Authorization: `Bearer ${tokenOperador}` },
    });
    try {
      // Sin el cuerpo en el mensaje: la alta de persona puede devolver una contraseña.
      const r = await api.post(`operador/empresas/${empresa.id}/personas`, { data: { email, password, rol: "ADMIN" } });
      expect(r.status(), "alta del ADMIN de prueba").toBe(201);
    } finally {
      await api.dispose();
    }
    const contexto = await navegador.newContext({ baseURL });
    const pagina = await contexto.newPage();
    await pagina.goto("/entrar");
    await pagina.getByLabel("Email").fill(email);
    await pagina.getByLabel("Contraseña").fill(password);
    await pagina.getByRole("button", { name: "Entrar" }).click({ timeout: 120_000 });
    try {
      await expect(pagina, "el ADMIN de empresa no llegó al panel").toHaveURL(/\/mi-empresa$/, { timeout: 60_000 });
    } catch (error) {
      await denunciarThrottle(pagina);
      throw error;
    }
    await contexto.storageState({ path: "e2e/.auth/admin.json" });
    writeFileSync("e2e/.auth/admin-datos.json", JSON.stringify({ tenantId: empresa.id, nombre: empresa.nombre, email }));
  } catch (error) {
    limpiarTodo();
    throw error;
  }
  return limpiarTodo;
}
