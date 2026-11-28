import { chromium, expect, type FullConfig } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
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
  } finally {
    await navegador.close();
  }
}
