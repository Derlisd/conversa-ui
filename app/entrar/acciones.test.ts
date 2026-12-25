import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Los mapeos de `acciones.ts` (status de la API -> mensaje o aviso) son puros:
 * se prueban acá, mockeando `apiFetch`, sin gastar un solo login del presupuesto
 * de throttle de la API (los e2e cubren el camino feliz y el 401 del segundo paso).
 */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), guardarSesion: vi.fn(), borrarSesion: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: mocks.apiFetch,
}));
vi.mock("@/lib/sesion", () => ({ guardarSesion: mocks.guardarSesion, borrarSesion: mocks.borrarSesion }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { AVISOS } from "./avisos";
import { elegirEmpresa, entrar } from "./acciones";
import { empresasParaElegir } from "./empresas";

const formulario = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const credenciales = formulario({ email: "ana@example.com", password: "una-clave" });
const unaEmpresa = [{ tenant_id: "t1", nombre: "Uno", slug: "uno", rol: "ADMIN" }];

beforeEach(() => vi.clearAllMocks());

describe("entrar: el primer paso", () => {
  it.each([
    [401, "El email o la contraseña no son correctos."],
    [429, "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo."],
    [500, "No pudimos entrar ahora. Probá de nuevo en un momento."],
  ])("un %i de la API se muestra con el mensaje propio, sin el cuerpo", async (status, mensaje) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { message: "CUERPO-CRUDO", token: "SECRETO" }, "/auth/login"));
    const estado = await entrar({}, credenciales);
    expect(estado.error).toBe(mensaje);
    expect(JSON.stringify(estado)).not.toMatch(/CUERPO-CRUDO|SECRETO/);
  });

  it("un error que no es de la API (red caída) da el mensaje genérico, sin su texto", async () => {
    mocks.apiFetch.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:3100"));
    const estado = await entrar({}, credenciales);
    expect(estado.error).toBe("No pudimos entrar ahora. Probá de nuevo en un momento.");
  });

  it("con una sola membresía encadena /auth/empresa y, si esa falla con 404, no entra", async () => {
    mocks.apiFetch
      .mockResolvedValueOnce({ token_seleccion: "ts", empresas: unaEmpresa })
      .mockRejectedValueOnce(new ErrorApi(404, null, "/auth/empresa"));
    const estado = await entrar({}, credenciales);
    expect(estado.error).toBe(AVISOS["empresa-no-disponible"]);
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
  });
});

describe("elegirEmpresa: el segundo paso", () => {
  const eleccion = formulario({ token_seleccion: "ts", tenant_id: "t1" });

  it.each([
    [401, "vencido"],
    [404, "empresa-no-disponible"],
    [500, "error"],
  ])("un %i de /auth/empresa vuelve al primer paso con aviso=%s", async (status, aviso) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "/auth/empresa"));
    await expect(elegirEmpresa(eleccion)).rejects.toThrow(`REDIRECT /entrar?aviso=${aviso}`);
    expect(mocks.guardarSesion).not.toHaveBeenCalled();
  });

  it("guarda la sesión y manda a /hoy si es operador, al panel si no", async () => {
    mocks.apiFetch.mockResolvedValue({ access_token: "jwt", usuario: { es_operador: true } });
    await expect(elegirEmpresa(eleccion)).rejects.toThrow("REDIRECT /hoy");
    expect(mocks.guardarSesion).toHaveBeenCalledWith("jwt");

    mocks.apiFetch.mockResolvedValue({ access_token: "jwt", usuario: { es_operador: false } });
    await expect(elegirEmpresa(eleccion)).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("vuelve a /copiloto sólo si `volver` es exactamente /copiloto (nunca una URL del navegador)", async () => {
    mocks.apiFetch.mockResolvedValue({ access_token: "jwt", usuario: { es_operador: false } });
    await expect(elegirEmpresa(formulario({ token_seleccion: "ts", tenant_id: "t1", volver: "/copiloto" }))).rejects.toThrow("REDIRECT /copiloto");
    await expect(elegirEmpresa(formulario({ token_seleccion: "ts", tenant_id: "t1", volver: "https://malo.example" }))).rejects.toThrow("REDIRECT /mi-empresa");
  });
});

describe("empresasParaElegir: el selector sólo ofrece donde la persona puede usar el panel", () => {
  const e = (tenant_id: string, rol: string) => ({ tenant_id, nombre: tenant_id, slug: tenant_id, rol, estado: "ACTIVO" as const });

  it("saca las empresas donde es AGENTE", () => {
    expect(empresasParaElegir([e("a", "ADMIN"), e("b", "AGENTE"), e("c", "ADMIN")]).map((x) => x.tenant_id)).toEqual(["a", "c"]);
  });

  it("si no es ADMIN en ninguna, no filtra: entra y /sin-acceso se lo explica", () => {
    expect(empresasParaElegir([e("a", "AGENTE"), e("b", "AGENTE")]).map((x) => x.tenant_id)).toEqual(["a", "b"]);
  });
});

describe("entrar: el selector con roles mezclados", () => {
  it("con una ADMIN y una AGENTE no pregunta: entra directo a la ADMIN", async () => {
    mocks.apiFetch
      .mockResolvedValueOnce({
        token_seleccion: "ts",
        empresas: [
          { tenant_id: "ag", nombre: "Ag", slug: "ag", rol: "AGENTE" },
          { tenant_id: "ad", nombre: "Ad", slug: "ad", rol: "ADMIN" },
        ],
      })
      .mockResolvedValueOnce({ access_token: "jwt", usuario: { es_operador: false } });
    await expect(entrar({}, credenciales)).rejects.toThrow("REDIRECT /mi-empresa");
    expect(mocks.apiFetch.mock.calls[1][1].body).toBe(JSON.stringify({ tenant_id: "ad" }));
  });

  it("con dos ADMIN y una AGENTE ofrece sólo las dos ADMIN", async () => {
    mocks.apiFetch.mockResolvedValueOnce({
      token_seleccion: "ts",
      empresas: [
        { tenant_id: "a1", nombre: "A1", slug: "a1", rol: "ADMIN" },
        { tenant_id: "ag", nombre: "Ag", slug: "ag", rol: "AGENTE" },
        { tenant_id: "a2", nombre: "A2", slug: "a2", rol: "ADMIN" },
      ],
    });
    const estado = await entrar({}, credenciales);
    expect(estado.seleccion?.empresas.map((x) => x.tenant_id)).toEqual(["a1", "a2"]);
  });
});

describe("el destino según el rol: el AGENTE va a la bandeja", () => {
  const sesionDe = (es_operador: boolean) => ({ access_token: "jwt", usuario: { es_operador } });
  const login = (rol: string) => ({ token_seleccion: "ts", empresas: [{ tenant_id: "t1", nombre: "Uno", slug: "uno", rol }] });

  it.each([
    ["AGENTE", false, "/bandeja"],
    ["ADMIN", false, "/mi-empresa"],
    ["ADMIN", true, "/hoy"],
    ["AGENTE", true, "/hoy"],
  ])("una sola empresa como %s (operador: %s) va a %s", async (rol, operador, destino) => {
    mocks.apiFetch.mockResolvedValueOnce(login(rol)).mockResolvedValueOnce(sesionDe(operador));
    await expect(entrar({}, credenciales)).rejects.toThrow(`REDIRECT ${destino}`);
  });

  it("elegir una empresa con rol AGENTE va a /bandeja: el rol es el de la empresa elegida", async () => {
    mocks.apiFetch.mockResolvedValue(sesionDe(false));
    const campos = { token_seleccion: "ts", tenant_id: "t2", rol_t1: "ADMIN", rol_t2: "AGENTE" };
    await expect(elegirEmpresa(formulario(campos))).rejects.toThrow("REDIRECT /bandeja");
  });

  it("un rol inventado en el formulario cae en /mi-empresa", async () => {
    mocks.apiFetch.mockResolvedValue(sesionDe(false));
    await expect(elegirEmpresa(formulario({ token_seleccion: "ts", tenant_id: "t1", rol_t1: "https://malo.example" }))).rejects.toThrow("REDIRECT /mi-empresa");
  });
});
