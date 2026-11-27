import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `next/headers` no existe fuera de una request de Next, así que acá se
 * reemplaza por un almacén en memoria. Esto NO prueba que el navegador no
 * pueda leer la cookie — eso sólo se prueba contra un navegador de verdad, y
 * es lo que hace `e2e/sesion.spec.ts`. Lo que se prueba acá son las opciones
 * con las que se escribe y la decisión de `leerSesion`.
 */
const mocks = vi.hoisted(() => {
  const almacen = new Map<string, string>();
  return {
    almacen,
    store: {
      get: (nombre: string) =>
        almacen.has(nombre) ? { name: nombre, value: almacen.get(nombre)! } : undefined,
      set: vi.fn(),
      delete: vi.fn(),
    },
  };
});

vi.mock("next/headers", () => ({ cookies: async () => mocks.store }));
// `connection()` sólo existe dentro de un request de Next (ver `sesionCruda`).
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

import { NOMBRE_COOKIE_SESION } from "./nombre-cookie";
import { adjuntarCredencial, borrarSesion, guardarSesion, leerSesion } from "./sesion";

const base64url = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");

/** Arma un JWT con la forma de los que emite `POST /auth/empresa`. La firma es basura: nadie la verifica acá. */
function tokenDePrueba(
  payload: Record<string, unknown>,
  firma = "firma-que-nadie-verifica",
): string {
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(payload)}.${firma}`;
}

/**
 * Igual que `tokenDePrueba`, pero con el payload escrito como JSON crudo.
 * Hace falta para los casos que `JSON.stringify` no puede expresar: convierte
 * `Infinity` en `null`, así que un `exp` infinito sólo se puede plantar
 * escribiendo el JSON a mano — y `JSON.parse` sí lo devuelve como `Infinity`.
 */
function tokenConPayloadCrudo(json: string, firma = "firma-que-nadie-verifica"): string {
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${Buffer.from(json).toString(
    "base64url",
  )}.${firma}`;
}

const PAYLOAD_VIVO = {
  sub: "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1",
  tenant_id: "12b0c291-6d93-44f6-823a-6d30d696fbff",
  email: "operador@ejemplo.local",
  tipo: "sesion",
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 3600,
};

beforeEach(() => {
  mocks.almacen.clear();
  mocks.store.set.mockClear();
  mocks.store.delete.mockClear();
});

describe("leerSesion", () => {
  it("devuelve null cuando no hay cookie", async () => {
    expect(await leerSesion()).toBeNull();
  });

  it("devuelve null cuando el exp del token ya pasó", async () => {
    // Review Focus 1: el token dura 1d y no hay refresco. Vencido, la API
    // responde 404 en TODO (OperadorJwtGuard finge ruta inexistente), que es
    // indistinguible de "no existe". Por eso la sesión se juzga acá, por la
    // cookie, y nunca por el status de la respuesta (R8).
    const vencido = tokenDePrueba({
      ...PAYLOAD_VIVO,
      iat: Math.floor(Date.now() / 1000) - 7200,
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    mocks.almacen.set(NOMBRE_COOKIE_SESION, vencido);

    expect(await leerSesion()).toBeNull();
  });

  it("no verifica la firma: un token con firma basura pero exp vivo se lee", async () => {
    // A PROPÓSITO. Verificar la firma acá exigiría tener `JWT_SECRET` en la
    // consola, que es exactamente lo que D-C evita: el secreto de firma vive
    // en la API y en ningún otro lado. **La API verifica** en cada request.
    // La consola sólo decide si vale la pena mandarlo.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, tokenDePrueba(PAYLOAD_VIVO, "no-es-una-firma"));

    const sesion = await leerSesion();

    expect(sesion).not.toBeNull();
    expect(sesion!.usuarioId).toBe(PAYLOAD_VIVO.sub);
    expect(sesion!.tenantId).toBe(PAYLOAD_VIVO.tenant_id);
    expect(sesion!.email).toBe(PAYLOAD_VIVO.email);
    expect(sesion!.expiraEn.getTime()).toBe(PAYLOAD_VIVO.exp * 1000);
  });

  it("devuelve null cuando al token le falta la firma", async () => {
    // Important 1, ronda 1: un valor de DOS partes es un JWT al que le sacaron
    // la firma, y su payload decodifica perfecto. Sin la guarda de
    // `partes.length !== 3` se leería como una sesión válida — y un token sin
    // firma no es un token. La API lo rechazaría con 404, que en la consola es
    // indistinguible de "no existe" (R8): el operador vería "no hay ninguna
    // empresa" en vez de volver a entrar.
    const base64 = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");
    const sinFirma = `${base64({ alg: "HS256", typ: "JWT" })}.${base64(PAYLOAD_VIVO)}`;
    mocks.almacen.set(NOMBRE_COOKIE_SESION, sinFirma);

    expect(await leerSesion()).toBeNull();
  });

  it("devuelve null cuando el payload no trae los cuatro claims con su tipo", async () => {
    // Important 1, ronda 1. Sin la validación de claims, un payload sin `exp`
    // produce `new Date(NaN)`, y `NaN <= Date.now()` es `false`: la sesión
    // saldría **viva** con `expiraEn` inválido y `usuarioId` `undefined`. Es la
    // trampa de R8 materializada, y es peor que un null porque la consola
    // seguiría adelante creyendo que hay con qué.
    const payloads: [string, Record<string, unknown>][] = [
      ["vacío", {}],
      ["sin exp", { sub: PAYLOAD_VIVO.sub, email: PAYLOAD_VIVO.email, tenant_id: PAYLOAD_VIVO.tenant_id }],
      ["exp como string", { ...PAYLOAD_VIVO, exp: String(PAYLOAD_VIVO.exp) }],
      ["sin sub", { ...PAYLOAD_VIVO, sub: undefined }],
      ["sub no string", { ...PAYLOAD_VIVO, sub: 123 }],
      ["sin tenant_id", { ...PAYLOAD_VIVO, tenant_id: undefined }],
      ["sin email", { ...PAYLOAD_VIVO, email: undefined }],
    ];

    for (const [caso, payload] of payloads) {
      mocks.almacen.set(NOMBRE_COOKIE_SESION, tokenDePrueba(payload));
      expect(await leerSesion(), caso).toBeNull();
    }
  });

  it("devuelve null cuando el exp no es un instante representable", async () => {
    // Minor N1, ronda 2. `typeof exp === "number"` acepta `Infinity`, y
    // `Infinity <= Date.now()` es `false`: el payload pasaba la guarda de tipo
    // Y el filtro de vencimiento, y salía una sesión **viva** con
    // `expiraEn = Invalid Date`. Es la trampa de R8 por la última puerta que
    // quedaba abierta. Un finito enorme hace lo mismo sin ser infinito: se sale
    // del rango de `Date` y también da Invalid Date. Por eso la guarda es
    // "¿`expiraEn` es una fecha válida?" y no "¿`exp` es un número?".
    const claims =
      `"sub":"${PAYLOAD_VIVO.sub}","email":"${PAYLOAD_VIVO.email}",` +
      `"tenant_id":"${PAYLOAD_VIVO.tenant_id}"`;
    const casos: [string, string][] = [
      ["exp infinito", `{${claims},"exp":1e400}`],
      ["exp fuera del rango de Date", `{${claims},"exp":1e300}`],
    ];

    for (const [caso, json] of casos) {
      mocks.almacen.set(NOMBRE_COOKIE_SESION, tokenConPayloadCrudo(json));
      expect(await leerSesion(), caso).toBeNull();

      // Y la otra mitad: tampoco se adjunta una credencial cuya sesión no se
      // puede juzgar.
      const cabeceras = new Headers();
      expect(await adjuntarCredencial(cabeceras), caso).toBe(false);
      expect(cabeceras.has("Authorization"), caso).toBe(false);
    }
  });

  it("devuelve null cuando el token no es un JWT", async () => {
    for (const basura of ["no-soy-un-jwt", "a.b", "a.{{{.c", ""]) {
      mocks.almacen.set(NOMBRE_COOKIE_SESION, basura);
      expect(await leerSesion(), basura).toBeNull();
    }
  });
});

describe("la Sesion no lleva el token", () => {
  it("leerSesion devuelve los claims y nada que se parezca al JWT", async () => {
    // Regresión del Important 3 de la ronda 1. El tipo `Sesion` NO tiene
    // `token`: mientras exista una expresión cuyo valor sea el JWT, existe algo
    // que alguien puede pasar como prop a un Client Component o devolver desde
    // una Server Action, y en los dos casos se serializa y llega al navegador —
    // con lo cual la cookie httpOnly no habría servido para nada. El acto de
    // adjuntar la credencial vive en `adjuntarCredencial`, que no devuelve el
    // valor.
    const token = tokenDePrueba(PAYLOAD_VIVO);
    mocks.almacen.set(NOMBRE_COOKIE_SESION, token);

    const sesion = await leerSesion();

    expect(sesion).not.toBeNull();
    expect(Object.keys(sesion!), "la Sesion volvió a tener token").not.toContain("token");
    // Y nada derivado tampoco: se afirma sobre un booleano para que un rojo no
    // imprima el JWT.
    expect(JSON.stringify(sesion).includes(token), "el JWT se serializa con la Sesion").toBe(
      false,
    );
  });
});

describe("adjuntarCredencial", () => {
  it("pone el Authorization Bearer y devuelve true cuando la sesión está viva", async () => {
    const token = tokenDePrueba(PAYLOAD_VIVO);
    mocks.almacen.set(NOMBRE_COOKIE_SESION, token);
    const cabeceras = new Headers();

    expect(await adjuntarCredencial(cabeceras)).toBe(true);
    expect(cabeceras.get("Authorization")).toBe(`Bearer ${token}`);
  });

  it("devuelve false y no toca las cabeceras cuando no hay cookie", async () => {
    const cabeceras = new Headers();

    expect(await adjuntarCredencial(cabeceras)).toBe(false);
    expect(cabeceras.has("Authorization")).toBe(false);
  });

  it("devuelve false y no toca las cabeceras cuando el token está mal formado", async () => {
    // Misma decisión que `leerSesion`, porque sale de la misma función: lo que
    // no se puede juzgar, no se manda.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, tokenDePrueba({}));
    const cabeceras = new Headers();

    expect(await adjuntarCredencial(cabeceras)).toBe(false);
    expect(cabeceras.has("Authorization")).toBe(false);
  });

  it("devuelve false y no toca las cabeceras cuando el token ya venció", async () => {
    // El corazón de R8: la cookie está, el token no sirve. Adjuntarlo igual
    // produciría un 404 de la API indistinguible de "no existe". La decisión
    // del `exp` vive en el mismo lugar que la lectura del valor, a propósito:
    // separarlas deja dos lugares que pueden derivar hasta que se mande un
    // token que `leerSesion` ya considera muerto.
    mocks.almacen.set(
      NOMBRE_COOKIE_SESION,
      tokenDePrueba({ ...PAYLOAD_VIVO, exp: Math.floor(Date.now() / 1000) - 60 }),
    );
    const cabeceras = new Headers();

    expect(await adjuntarCredencial(cabeceras)).toBe(false);
    expect(cabeceras.has("Authorization")).toBe(false);
  });
});

describe("guardarSesion", () => {
  it("escribe la cookie httpOnly, secure, sameSite lax", async () => {
    const token = tokenDePrueba(PAYLOAD_VIVO);

    await guardarSesion(token);

    expect(mocks.store.set).toHaveBeenCalledTimes(1);
    const [opciones] = mocks.store.set.mock.calls[0] as [Record<string, unknown>];
    expect(opciones.name).toBe(NOMBRE_COOKIE_SESION);
    expect(opciones.value).toBe(token);
    expect(opciones.httpOnly).toBe(true);
    expect(opciones.secure).toBe(true);
    expect(opciones.sameSite).toBe("lax");
    expect(opciones.path).toBe("/");
    // `maxAge` sale del `exp` del token para que el navegador tire la cookie
    // cuando el token muera, en vez de dejar una cookie viva con un token
    // muerto adentro (que es la trampa del Review Focus 1).
    expect(opciones.maxAge).toBeGreaterThan(3500);
    expect(opciones.maxAge).toBeLessThanOrEqual(3600);
  });
});

describe("borrarSesion", () => {
  it("borra la cookie de sesión", async () => {
    await borrarSesion();

    expect(mocks.store.delete).toHaveBeenCalledWith(NOMBRE_COOKIE_SESION);
  });
});
