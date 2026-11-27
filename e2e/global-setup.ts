import { chromium, expect, type FullConfig } from "@playwright/test";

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
    await pagina.getByRole("button", { name: "Entrar" }).click();
    await expect(
      pagina,
      "El login del operador de prueba no llegó a /hoy: ¿la API de 3100 está arriba y las credenciales son las del seed?",
    ).toHaveURL(/\/hoy$/);
    await contexto.storageState({ path: "e2e/.auth/operador.json" });
  } finally {
    await navegador.close();
  }
}
