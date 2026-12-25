import { beforeEach, describe, expect, it, vi } from "vitest";

/** La Server Action del enlace de la bandeja, con `apiFetch` simulado. Sin navegador ni API. */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { cambiarModoDeEmpresaAction, generarEnlaceAction } from "./acciones";

const TENANT = "11111111-1111-4111-8111-111111111111";
const USUARIO = "22222222-2222-4222-8222-222222222222";
const ENLACE = "https://bandeja.example/app/login?sso_auth_token=inventado";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("generarEnlaceAction", () => {
  it("sin sesión manda a entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(generarEnlaceAction(TENANT, USUARIO, {})).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("ids que no son UUID no llegan a la API", async () => {
    expect((await generarEnlaceAction("x", USUARIO, {})).error).toBeTruthy();
    expect((await generarEnlaceAction(TENANT, "../x", {})).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("pide el enlace de ESA persona en ESA empresa y lo devuelve en el estado", async () => {
    mocks.apiFetch.mockResolvedValue({ url: ENLACE });
    await expect(generarEnlaceAction(TENANT, USUARIO, {})).resolves.toEqual({ url: ENLACE });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/bandeja/enlaces`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ usuario_id: USUARIO });
  });

  it("una respuesta sin una URL http(s) no se muestra como enlace", async () => {
    for (const url of [undefined, "", 7, "javascript:alert(1)"]) {
      mocks.apiFetch.mockResolvedValue({ url });
      const r = await generarEnlaceAction(TENANT, USUARIO, {});
      expect(r.url).toBeUndefined();
      expect(r.error).toMatch(/no pudimos/i);
    }
  });

  it.each([
    [404, /ya no es administradora/i],
    [409, /todavía no se puede/i],
    [502, /no respondió/i],
    [500, /no respondió/i],
  ])("un %i de la API da un mensaje propio y legible", async (status, patron) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { message: "detalle interno SECRETO" }, "x"));
    const r = await generarEnlaceAction(TENANT, USUARIO, {});
    expect(r.error).toMatch(patron);
    expect(r.error).not.toContain("SECRETO");
    expect(r.url).toBeUndefined();
  });

  it("si la red falla (la API caída) tampoco rompe: mensaje propio", async () => {
    mocks.apiFetch.mockRejectedValue(new TypeError("fetch failed"));
    expect((await generarEnlaceAction(TENANT, USUARIO, {})).error).toMatch(/no respondió/i);
  });

  it("no escribe el enlace en ningún log", async () => {
    const espías = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mocks.apiFetch.mockResolvedValue({ url: ENLACE });
    await generarEnlaceAction(TENANT, USUARIO, {});
    for (const e of espías) expect(e).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("cambiarModoDeEmpresaAction", () => {
  it("sin sesión manda a entrar; un id o un modo raro no llega a la API", async () => {
    expect((await cambiarModoDeEmpresaAction("../x", "CONECTA")).error).toBeTruthy();
    expect((await cambiarModoDeEmpresaAction(TENANT, "OTRO" as never)).error).toBeTruthy();
    mocks.leerSesion.mockResolvedValue(null);
    await expect(cambiarModoDeEmpresaAction(TENANT, "CONECTA")).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each(["CONECTA", "CHATWOOT"] as const)("pasa ESA empresa a %s y relee la pantalla", async (modo) => {
    mocks.apiFetch.mockResolvedValue({ modo, sin_tope: false });
    expect((await cambiarModoDeEmpresaAction(TENANT, modo)).hecho).toBeTruthy();
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect([ruta, init.method, JSON.parse(init.body)]).toEqual([`/operador/empresas/${TENANT}/bandeja/modo`, "PATCH", { modo }]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${TENANT}/bandeja`);
  });

  it.each([[404, /ya no existe/i], [500, /no pudimos cambiar/i]])("un %i da un mensaje propio", async (status, patron) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { message: "detalle interno SECRETO" }, "x"));
    const r = await cambiarModoDeEmpresaAction(TENANT, "CONECTA");
    expect(r.error).toMatch(patron);
    expect(r.error).not.toContain("SECRETO");
  });
});
