import { expect, test } from "@playwright/test";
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
 * Este test es la verificación por mutación del Step 10 de la Task 2: sacarle
 * `httpOnly: true` a `lib/sesion.ts` tiene que ponerlo **rojo**. La cookie de
 * la sesión la escribió `guardarSesion` después de un login real por la
 * pantalla `/entrar` (`e2e/global-setup.ts`, que entra una vez y guarda el
 * estado): el arnés `app/pruebas/sesion` que hacía de login hasta la Task 2
 * ya no existe, y esta afirmación apunta al camino de verdad.
 *
 * Requiere: la API en `http://localhost:3100` y las credenciales del operador
 * en `.env.local`.
 */

const NOMBRE_COOKIE = NOMBRE_COOKIE_SESION;
const SIN_SESION = { cookies: [], origins: [] };

test("después de un login real, el navegador no puede alcanzar el token", async ({
  page,
  context,
}) => {
  // La sesión viene del `storageState` del global-setup: un login real.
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
  await page.goto("/hoy");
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

test.describe("sin sesión", () => {
  test.use({ storageState: SIN_SESION });

  test("una URL que no existe se dice en castellano y con salida, no con el 404 de fábrica", async ({ page }) => {
    // Los `not-found.tsx` de `(consola)` y `(panel)` sólo atienden al `notFound()` de una pantalla DE SU GRUPO: una URL que
    // no existe no pertenece a ningún segmento y caía en el 404 por defecto de Next —"This page could not be found", en
    // inglés, sin salida— en un producto escrito entero en castellano. Lo vi a ojo en `/llaves/23` y en `/hoy/23`.
    // Sin sesión A PROPÓSITO: una ruta inexistente no la toca el matcher del proxy, así que no redirige, y el 404 es el
    // mismo para cualquiera. Que siga siendo 404 importa tanto como el texto: es lo que hace que una ruta que no existe y
    // una que existe pero no es tuya se vean igual desde afuera.
    const respuesta = await page.goto("/una-ruta-que-no-existe-" + Date.now());
    expect(respuesta?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "No encontramos esa página", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Volver al inicio" })).toBeVisible();
    await expect(page.getByText("This page could not be found")).toHaveCount(0);
  });

  test("una sección de la consola manda a /entrar", async ({ page }) => {
    // `proxy.ts`: comodidad de navegación. No prueba autorización — eso lo hace
    // la API con 404 — prueba que el matcher cubre la sección.
    for (const seccion of ["/hoy", "/empresas", "/canales", "/entregas", "/consumo", "/cuenta"]) {
      await page.goto(seccion);
      await expect(page, seccion).toHaveURL(/\/entrar$/);
    }
    // Y una subruta, que es la otra mitad del matcher.
    await page.goto("/empresas/12b0c291-6d93-44f6-823a-6d30d696fbff");
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test("la raíz manda a /entrar, con un 307 de verdad", async ({ page, request }) => {
    // No un 200 con un <meta refresh> (lo que hace un redirect() dentro de un Suspense).
    const respuesta = await request.get("/", { maxRedirects: 0 });
    expect(respuesta.status()).toBe(307);
    expect(respuesta.headers()["location"]).toMatch(/\/entrar$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test("una cookie que no es un token vivo no sirve: /hoy manda a /entrar (R8)", async ({ page, context, baseURL }) => {
    // El proxy sólo mira que la cookie exista, así que esto lo deja pasar; la
    // que decide es `leerSesion()` en el layout de la consola. Un JWT de forma
    // correcta pero vencido (no es un secreto: está firmado con nada).
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const vencido = [
      b64({ alg: "none" }),
      b64({ sub: "x", email: "x@example.com", tenant_id: "x", exp: 1 }),
      "firma",
    ].join(".");
    await context.addCookies([{ name: NOMBRE_COOKIE, value: vencido, url: baseURL! }]);

    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test.describe("con sesión", () => {
  test("el proxy deja pasar y la consola dibuja el riel", async ({ page }) => {
    await page.goto("/hoy");
    await expect(page).toHaveURL(/\/hoy$/);
    await expect(page.getByRole("navigation", { name: "Secciones" })).toBeVisible();
  });

  test("/hoy no deja errores en la consola del navegador", async ({ page }) => {
    // Sin `await connection()` en `sesionCruda` (lib/sesion.ts), Next avisa en dev:
    // "encountered the unstable value `Date.now()` while prerendering".
    const errores: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errores.push(m.text());
    });
    page.on("pageerror", (e) => errores.push(String(e)));
    await page.goto("/hoy");
    await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(errores, "errores en /hoy").toEqual([]);
  });

  test("la raíz manda a /hoy", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/hoy$/);
  });
});
