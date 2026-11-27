import { expect, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";
// Relativo y no por el alias `@/`: este archivo lo transpila Playwright, no Next.
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";

/**
 * La tesis de la Task 2, contra un navegador de verdad: **el token del
 * operador no es alcanzable desde el JavaScript de la página.**
 *
 * El operador ve y administra todas las empresas; su JWT es la credencial de
 * mayor alcance del sistema. Si fuera alcanzable desde el navegador, un XSS en
 * cualquier pantalla de la consola se llevaría esa sesión entera.
 *
 * Este test es la verificación por mutación del Step 10: sacarle
 * `httpOnly: true` a `lib/sesion.ts` tiene que ponerlo **rojo**. Si queda
 * verde, el test no sirve. La cookie la escribe `guardarSesion` después de un
 * login real contra la API (ver `app/pruebas/sesion/route.ts`), justamente
 * para que `lib/sesion.ts` esté en el camino.
 *
 * Requiere: la API en `http://localhost:3100`, y `E2E_OPERADOR_EMAIL` +
 * `E2E_OPERADOR_PASSWORD` en el entorno del servidor de Next (`.env.local`).
 */

const NOMBRE_COOKIE = NOMBRE_COOKIE_SESION;

/** Entra de verdad y deja la cookie en el contexto del navegador. */
async function entrar(request: APIRequestContext) {
  const respuesta = await request.post("/pruebas/sesion");
  expect(
    respuesta.status(),
    "El arnés de login respondió " +
      respuesta.status() +
      ". 404 = falta E2E_OPERADOR_EMAIL/E2E_OPERADOR_PASSWORD en el entorno del servidor de Next " +
      "(.env.local); 500 = la API de 3100 no está arriba o devolvió un error. Este test NO se saltea: " +
      "es el único que prueba que el token no llega al navegador.",
  ).toBe(204);
}

test("después de un login real, el navegador no puede alcanzar el token", async ({
  page,
  context,
}) => {
  await entrar(page.request);

  // El runner no es la página: Playwright ve la cookie del contexto aunque el
  // JavaScript de la página no pueda. De acá sale el valor para poder afirmar
  // que no aparece en ningún otro lado.
  const cookie = (await context.cookies()).find((c) => c.name === NOMBRE_COOKIE);
  expect(cookie, "no quedó ninguna cookie de sesión después de entrar").toBeDefined();
  expect(cookie!.value.length, "la cookie está vacía").toBeGreaterThan(0);

  // LA TESIS, primero: lo que la página NO ve. Va antes que las afirmaciones
  // sobre los atributos de la cookie a propósito — si fuera al revés, la
  // mutación del Step 10 (sacar `httpOnly: true` de `lib/sesion.ts`) cortaría
  // en el atributo y esta afirmación, que es la que importa, no llegaría a
  // correr nunca.
  await page.goto("/");
  const cookieDesdeLaPagina = await page.evaluate(() => document.cookie);
  const almacenamiento = await page.evaluate(() => ({
    local: JSON.stringify(Object.entries(localStorage)),
    sesion: JSON.stringify(Object.entries(sessionStorage)),
  }));

  // Se afirma sobre BOOLEANOS, no sobre las cadenas. `not.toContain` imprime
  // la cadena recibida cuando falla, así que afirmar sobre `document.cookie`
  // directamente haría que un rojo —justo el rojo que importa— escupiera el
  // JWT del operador en la salida del test y en `test-results/`. Eso es
  // exactamente lo que la Global Constraint prohíbe. Así, un rojo dice
  // "esperaba false, recibí true" y nada más.
  //
  // El token tampoco se le pasa a `page.evaluate`: eso lo metería en el
  // contexto de JavaScript de la página, que es de donde lo estamos sacando.
  // La comparación se hace acá, en Node.
  expect(
    cookieDesdeLaPagina.includes(NOMBRE_COOKIE),
    "document.cookie nombra la cookie de sesión",
  ).toBe(false);
  expect(cookieDesdeLaPagina.includes(cookie!.value), "document.cookie contiene el token").toBe(
    false,
  );

  // Tampoco por la otra puerta: nada del token en el almacenamiento del navegador.
  expect(almacenamiento.local.includes(cookie!.value), "localStorage tiene el token").toBe(false);
  expect(almacenamiento.sesion.includes(cookie!.value), "sessionStorage tiene el token").toBe(false);
  expect(almacenamiento.local.includes(NOMBRE_COOKIE), "localStorage nombra la sesión").toBe(false);
  expect(almacenamiento.sesion.includes(NOMBRE_COOKIE), "sessionStorage nombra la sesión").toBe(
    false,
  );

  // Y las cuatro opciones de D-C, como corroboración de POR QUÉ es
  // inalcanzable, para que un rojo diga cuál se cayó.
  expect(cookie!.httpOnly, "httpOnly").toBe(true);
  expect(cookie!.secure, "secure").toBe(true);
  expect(cookie!.sameSite, "sameSite").toBe("Lax");
  expect(cookie!.path, "path").toBe("/");
});

test("sin cookie de sesión, una sección de la consola manda a /entrar", async ({ page }) => {
  // `proxy.ts`: comodidad de navegación. No prueba autorización — eso lo hace
  // la API con 404 — prueba que el matcher cubre la sección.
  for (const seccion of ["/hoy", "/empresas", "/canales", "/entregas", "/consumo"]) {
    await page.goto(seccion);
    await expect(page, seccion).toHaveURL(/\/entrar$/);
  }
  // Y una subruta, que es la otra mitad del matcher.
  await page.goto("/empresas/12b0c291-6d93-44f6-823a-6d30d696fbff");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("con cookie de sesión, el proxy deja pasar", async ({ page }) => {
  await entrar(page.request);

  // `/hoy` todavía no existe (la trae la Task 3): lo que importa es que NO
  // hubo redirección a `/entrar`. El proxy juzga por la cookie, nada más.
  await page.goto("/hoy");
  await expect(page).toHaveURL(/\/hoy$/);
});
