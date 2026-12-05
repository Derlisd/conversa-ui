import { describe, expect, it } from "vitest";
import { config } from "../proxy";
import { seccionesConRuta } from "./pantallas-de-app";

/**
 * El matcher de `proxy.ts` es una lista a mano: una pantalla nueva que no esté ahí no redirige a `/entrar` sin cookie. Este test la
 * ata a las rutas que EXISTEN (misma idea que `PANTALLAS` en `e2e/build.spec.ts`): una pantalla de más o de menos lo pone rojo.
 * Fuera del matcher a propósito, y por nombre: `/entrar` y `/sin-acceso` (son el destino de la redirección).
 */
const SIN_PROXY = new Set(["entrar", "sin-acceso"]);
/**
 * En el matcher SIN pantalla propia: `/entregas` (las entregas viven en `/empresas/:id/entregas`). No es un olvido: `e2e/sesion.spec.ts`
 * afirma que sin sesión `/entregas` manda a /entrar, y quitarla cambiaría el comportamiento de la consola.
 *
 * QUÉ se perdería, para que nadie la "limpie" por dead code: hoy una visita sin sesión a `/entregas` REDIRIGE; sin la entrada
 * daría 404. O sea que el 404 revelaría que esa ruta no existe, y la redirección no revela nada — las rutas que existen y las que
 * no se comportan igual para quien no tiene sesión. Es poco, pero es a favor y gratis. Si algún día se quita, hay que quitar
 * también la aserción de `e2e/sesion.spec.ts`, A SABIENDAS y con su razón, no para poner la red en verde.
 *
 * Una entrada nueva acá tiene que tener su razón escrita.
 */
const SIN_PANTALLA = ["entregas"];

describe("el matcher de proxy.ts", () => {
  // Toda `app/`, sin lista de grupos: ver `lib/pantallas-de-app.ts` (la mutación que tiene que ponerlo rojo es `app/(grupo-nuevo)/x/page.tsx`).
  const secciones = seccionesConRuta("app")
    .filter((s) => !SIN_PROXY.has(s))
    .sort();

  it("cubre cada sección con pantalla, ella y sus subrutas", () => {
    const esperado = [...secciones, ...SIN_PANTALLA].flatMap((s) => [`/${s}`, `/${s}/:path*`]).sort();
    expect([...config.matcher].sort()).toEqual(esperado);
  });

  it("encontró las secciones (el test no es vacío)", () => {
    expect(secciones).toEqual(expect.arrayContaining(["hoy", "limite", "mi-empresa", "canales", "llaves", "hosts", "webhooks"]));
  });
});
