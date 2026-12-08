import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("react", async (o) => ({ ...(await o<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("./api", async (o) => ({ ...(await o<typeof import("./api")>()), apiFetch: mocks.apiFetch }));
vi.mock("./sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/navigation", () => ({ redirect: (d: string) => { throw new Error(`REDIRECT ${d}`); }, unstable_rethrow: (e: unknown) => { if (e instanceof Error && e.message.startsWith("REDIRECT")) throw e; } }));

import { ErrorApi } from "./api";
import { leerOpcional, leerRol } from "./ruteo";

beforeEach(() => { vi.clearAllMocks(); mocks.leerSesion.mockResolvedValue({ usuarioId: "u1" }); });
describe("leerRol", () => {
  it("lee el rol de personas/{yo}/atencion", async () => {
    mocks.apiFetch.mockResolvedValue({ rol: "AGENTE" });
    expect(await leerRol()).toBe("AGENTE");
    expect(mocks.apiFetch).toHaveBeenCalledWith("/mi-empresa/ruteo/personas/u1/atencion");
  });
  it("si falla, no lo sabe (null) y no tumba la pantalla", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, {}, "/x"));
    expect(await leerRol()).toBeNull();
  });
});
describe("leerOpcional", () => {
  it("un 5xx de una parte de la pantalla da null", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(503, {}, "/x"));
    expect(await leerOpcional("tablero/salud")).toBeNull();
  });
  it("devuelve el dato cuando anda", async () => {
    mocks.apiFetch.mockResolvedValue({ alertas: [] });
    expect(await leerOpcional("tablero/salud")).toEqual({ alertas: [] });
  });
});
