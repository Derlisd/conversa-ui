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

import { borrarSesion, guardarSesion, leerSesion, NOMBRE_COOKIE_SESION } from "./sesion";

const base64url = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");

/** Arma un JWT con la forma de los que emite `POST /auth/empresa`. La firma es basura: nadie la verifica acá. */
function tokenDePrueba(
  payload: Record<string, unknown>,
  firma = "firma-que-nadie-verifica",
): string {
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(payload)}.${firma}`;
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

  it("devuelve null cuando el token no es un JWT", async () => {
    for (const basura of ["no-soy-un-jwt", "a.b", "a.{{{.c", ""]) {
      mocks.almacen.set(NOMBRE_COOKIE_SESION, basura);
      expect(await leerSesion(), basura).toBeNull();
    }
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
