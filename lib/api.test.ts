import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * El único punto de paso hacia la API (R7). Lo que se prueba acá es que la
 * credencial se adjunta donde corresponde, que no se adjunta donde no, y que
 * ni el token ni el header `Authorization` se filtran al mensaje de un error.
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
// `connection()` sólo existe dentro de un request de Next (ver `sesionCruda` en lib/sesion.ts).
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

import { apiFetch, ErrorApi } from "./api";
import { NOMBRE_COOKIE_SESION } from "./nombre-cookie";

const base64url = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");

const TOKEN = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({
  sub: "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1",
  tenant_id: "12b0c291-6d93-44f6-823a-6d30d696fbff",
  email: "operador@ejemplo.local",
  tipo: "sesion",
  exp: Math.floor(Date.now() / 1000) + 3600,
})}.firma-que-nadie-verifica`;

const fetchFalso = vi.fn();

/** Una respuesta mínima, con `json` espiable para poder afirmar que un 204 no lo llama. */
function respuesta(status: number, cuerpo: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers({ "content-type": "application/json" }),
    json: vi.fn(async () => cuerpo),
    text: vi.fn(async () => JSON.stringify(cuerpo)),
  };
}

/** El `init` con el que se llamó a `fetch`, tipado para poder mirar los headers. */
function ultimoInit(): RequestInit {
  return fetchFalso.mock.calls.at(-1)![1] as RequestInit;
}

beforeEach(() => {
  mocks.almacen.clear();
  fetchFalso.mockReset();
  process.env.API_URL = "http://localhost:3100/api/v1";
  vi.stubGlobal("fetch", fetchFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("con FormData no fija Content-Type: el límite del multipart lo pone fetch", async () => {
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(200, {}));
    await apiFetch("/bandeja/x", { method: "POST", body: new FormData() });
    expect((fetchFalso.mock.calls.at(-1)![1].headers as Headers).has("Content-Type")).toBe(false);
  });

  it("adjunta Authorization Bearer con el token de la cookie", async () => {
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(200, { total: 3 }));

    const cuerpo = await apiFetch<{ total: number }>("/operador/tablero");

    expect(cuerpo).toEqual({ total: 3 });
    expect(fetchFalso.mock.calls[0][0]).toBe("http://localhost:3100/api/v1/operador/tablero");
    expect(new Headers(ultimoInit().headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("no adjunta Authorization cuando sinCredencial es true", async () => {
    // El login: `POST /auth/login` es anónimo. Mandarle el token de una
    // sesión vieja no serviría de nada y lo pondría en un request que no lo
    // necesita.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(200, { token_seleccion: "x", empresas: [] }));

    await apiFetch("/auth/login", {
      method: "POST",
      sinCredencial: true,
      body: JSON.stringify({ email: "a@b.com", password: "x" }),
    });

    expect(new Headers(ultimoInit().headers).has("authorization")).toBe(false);
  });

  it("lanza ErrorApi con el status cuando la API responde 4xx", async () => {
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(404, { message: "Not Found", statusCode: 404 }));

    const error = await apiFetch("/operador/tenants").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(404);
    expect((error as ErrorApi).cuerpo).toEqual({ message: "Not Found", statusCode: 404 });
  });

  it("no mete el token en el mensaje del ErrorApi", async () => {
    // Global Constraint: ningún secreto en un mensaje de error, un log ni la
    // salida de un test. `message` es el lugar más fácil de arruinarlo porque
    // es lo que termina en un stack trace y en la consola del servidor.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(401, { message: "Unauthorized" }));

    const error = (await apiFetch("/operador/tenants?token=secreto-en-la-url").catch(
      (e: unknown) => e,
    )) as ErrorApi;

    expect(error.message).not.toContain(TOKEN);
    expect(error.message).not.toContain("Bearer");
    expect(error.message).not.toContain("Authorization");
    // Ni el query string, que es otro lugar donde un secreto puede viajar.
    expect(error.message).not.toContain("secreto-en-la-url");
    expect(String(error.stack)).not.toContain(TOKEN);
  });

  it("sin sesión lanza y no manda ningún request", async () => {
    // Important 2, ronda 1. Es el contrato del que depende la Task 3: las
    // pantallas deciden por la cookie (`leerSesion()`) antes de llamar. Mandar
    // el request igual, sin credencial, trae un 404 de la API que es
    // indistinguible de "no existe" (R8), y la pantalla terminaría diciendo
    // "no hay ninguna empresa" a alguien que tiene que volver a entrar.
    // El almacén está vacío: no hay cookie.
    fetchFalso.mockResolvedValue(respuesta(200, { total: 0 }));

    await expect(apiFetch("/operador/tablero")).rejects.toThrow(/sin sesión/);
    expect(fetchFalso, "salió un request anónimo hacia la API").not.toHaveBeenCalled();
  });

  it("con la cookie vencida lanza y no manda ningún request", async () => {
    // El mismo contrato, pero por el camino que de verdad va a pasar en
    // producción: la cookie está, el token ya murió.
    mocks.almacen.set(
      NOMBRE_COOKIE_SESION,
      `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({
        sub: "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1",
        tenant_id: "12b0c291-6d93-44f6-823a-6d30d696fbff",
        email: "operador@ejemplo.local",
        tipo: "sesion",
        exp: Math.floor(Date.now() / 1000) - 60,
      })}.firma-que-nadie-verifica`,
    );
    fetchFalso.mockResolvedValue(respuesta(200, { total: 0 }));

    await expect(apiFetch("/operador/tablero")).rejects.toThrow(/sin sesión/);
    expect(fetchFalso, "salió un request con un token vencido").not.toHaveBeenCalled();
  });

  it("el cuerpo de la respuesta no entra en el mensaje del ErrorApi", async () => {
    // Los cuerpos de error de la API son datos: pueden traer de vuelta algo
    // que vino del cliente. Mostrarlos tiene que ser una decisión explícita de
    // quien atrapa el error, con `cuerpo`, y no un accidente de interpolar un
    // mensaje que después aparece en un log o en una pantalla.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    const cuerpo = {
      statusCode: 400,
      message: "dato-del-cliente-que-no-va-al-mensaje",
      detalle: ["otro-dato-del-cliente"],
    };
    fetchFalso.mockResolvedValue(respuesta(400, cuerpo));

    const error = (await apiFetch("/operador/tenants").catch((e: unknown) => e)) as ErrorApi;

    expect(error.message).not.toContain("dato-del-cliente-que-no-va-al-mensaje");
    expect(error.message).not.toContain("otro-dato-del-cliente");
    // Pero sigue estando, aparte, para quien lo quiera mirar.
    expect(error.cuerpo).toEqual(cuerpo);
  });

  it("no cachea nada, y quien llama puede decidir otra cosa", async () => {
    // Es una consola de operación: una lectura cacheada le muestra al operador
    // un estado que ya no es, y sobre eso toma decisiones.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(200, { total: 1 }));

    await apiFetch("/operador/tablero");
    expect(ultimoInit().cache, "el default dejó de ser no-store").toBe("no-store");

    // El `init` de quien llama gana sobre el default (importa el orden del
    // spread en `apiFetch`).
    await apiFetch("/operador/tablero", { cache: "force-cache" });
    expect(ultimoInit().cache).toBe("force-cache");
  });

  it("lanza si el llamador manda su propio Authorization sin sinCredencial", async () => {
    // Minor N3, ronda 2. `apiFetch` pisaba ese header en silencio. Hoy los dos
    // llamadores que mandan `Authorization` a mano usan `sinCredencial: true` y
    // son correctos, así que no hay bug — pero un llamador futuro que se olvide
    // la bandera vería su header evaporarse sin ningún aviso. Pedir las dos
    // cosas a la vez es un error de programación, no un caso de uso.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    fetchFalso.mockResolvedValue(respuesta(200, { total: 0 }));

    const error = (await apiFetch("/operador/tablero", {
      headers: { Authorization: "Bearer el-token-del-llamador" },
    }).catch((e: unknown) => e)) as Error;

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain("Authorization");
    // Sin el valor del header en el mensaje: podría ser una credencial.
    expect(error.message).not.toContain("el-token-del-llamador");
    expect(fetchFalso, "salió el request con el header pisado").not.toHaveBeenCalled();
  });

  it("un 204 no intenta parsear el cuerpo", async () => {
    // `PUT` de credenciales responde 204 sin cuerpo: parsearlo tiraría
    // "Unexpected end of JSON input" sobre una llamada que salió bien.
    mocks.almacen.set(NOMBRE_COOKIE_SESION, TOKEN);
    const sinCuerpo = respuesta(204, null);
    fetchFalso.mockResolvedValue(sinCuerpo);

    const cuerpo = await apiFetch<void>("/operador/canales/abc/credenciales", { method: "PUT" });

    expect(cuerpo).toBeUndefined();
    expect(sinCuerpo.json).not.toHaveBeenCalled();
    expect(sinCuerpo.text).not.toHaveBeenCalled();
  });
});
