import { describe, expect, it } from "vitest";
import { config } from "../proxy";
import { pantallasDeApp, seccionesConRuta } from "./pantallas-de-app";

/**
 * El matcher de `proxy.ts` es una lista a mano: una pantalla nueva que no esté ahí no redirige a `/entrar` sin cookie. Este test la
 * ata a las rutas que EXISTEN (misma idea que `PANTALLAS` en `e2e/build.spec.ts`): una pantalla de más o de menos lo pone rojo.
 * Fuera del matcher a propósito, y por nombre: `/entrar` y `/sin-acceso` (son el destino de la redirección) y `/copiloto` (iframe de Chatwoot: sin sesión muestra su propio plan B, no un login enmarcado) y `/borrar-datos` (pública: la abre cualquiera, sin cuenta).
 */
const SIN_PROXY = new Set(["entrar", "sin-acceso", "copiloto", "borrar-datos"]);
/** `/copiloto` SÍ está en el matcher, pero sólo para poner su CSP en cada pedido (nunca redirige). */
const SOLO_CSP = ["copiloto"];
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

describe("proxy.ts en /copiloto", () => {
  it("no redirige sin cookie y pone frame-ancestors con el entorno de ese momento", async () => {
    const { NextRequest } = await import("next/server");
    const { proxy } = await import("../proxy");
    process.env.CHATWOOT_ORIGEN = "https://chat.ejemplo.com/";
    const r = proxy(new NextRequest("http://localhost/copiloto"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-security-policy")).toBe("frame-ancestors 'self' https://chat.ejemplo.com");
    process.env.CHATWOOT_ORIGEN = "https://otro.com";
    expect(proxy(new NextRequest("http://localhost/copiloto/api/sugerencia")).headers.get("content-security-policy")).toContain("https://otro.com");
    delete process.env.CHATWOOT_ORIGEN;
  });
});

describe("proxy.ts en /bandeja", () => {
  const pedir = async (ruta: string) => {
    const { NextRequest } = await import("next/server");
    const { proxy } = await import("../proxy");
    return proxy(new NextRequest(`http://localhost${ruta}`));
  };

  it("/bandeja sin cookie redirige a /entrar", async () => {
    const r = await pedir("/bandeja");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://localhost/entrar");
  });

  it.each(["/bandeja/api/eventos", "/bandeja/api/datos/conversaciones", "/bandeja/api/x"])("%s sin cookie responde 401 sin redirigir", async (ruta) => {
    const r = await pedir(ruta);
    expect(r.status).toBe(401);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("el matcher incluye la bandeja y sus subrutas", () => {
    expect(config.matcher).toEqual(expect.arrayContaining(["/bandeja", "/bandeja/:path*"]));
  });
});

describe("el matcher de proxy.ts", () => {
  // Las secciones con PANTALLA, de toda `app/` y sin lista de grupos: ver `lib/pantallas-de-app.ts` (la mutación que tiene que ponerlo
  // rojo es `app/(grupo-nuevo)/x/page.tsx`).
  const conPantalla = [...new Set(pantallasDeApp("app").map((p) => p.seccion).filter((s): s is string => s !== null))];
  const secciones = conPantalla.filter((s) => !SIN_PROXY.has(s)).sort();
  /**
   * Una sección de puro `route.*` (un endpoint de API, p. ej. `app/api/<algo>/route.ts`) NO va al matcher, y por eso la lista esperada se
   * arma sólo con las que tienen pantalla: mandar a `/entrar` los pedidos sin cookie de un endpoint es otra decisión (un endpoint
   * contesta 401, no redirige), y un test que se pone rojo no debe empujar a tomarla de pasada. Si algún día aparece una, el test
   * de arriba NO se pone rojo pidiéndola; ésta falla si alguien la agrega al matcher sin haberlo decidido.
   */
  const soloRoute = seccionesConRuta("app").filter((s) => !conPantalla.includes(s));

  it("cubre cada sección con pantalla, ella y sus subrutas", () => {
    const esperado = [...secciones, ...SIN_PANTALLA, ...SOLO_CSP].flatMap((s) => [`/${s}`, `/${s}/:path*`]).sort();
    expect([...config.matcher].sort()).toEqual(esperado);
  });

  it("encontró las secciones (el test no es vacío)", () => {
    expect(secciones).toEqual(expect.arrayContaining(["hoy", "limite", "mi-empresa", "canales", "llaves", "hosts", "webhooks"]));
  });

  it("ninguna sección de puro route.* está en el matcher (hoy no hay ninguna: latente, a propósito)", () => {
    for (const s of soloRoute) expect(config.matcher).not.toContain(`/${s}`);
  });
});
