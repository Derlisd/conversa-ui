import { beforeEach, describe, expect, it, vi } from "vitest";

/** El mapeo 403 -> /sin-acceso es puro (espejo del 404 de `operador.ts`, ruling P2-G): se prueba sin gastar un login. */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: mocks.apiFetch,
}));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { leerMiEmpresa, RUTA_DEL_PANEL } from "./panel";

beforeEach(() => vi.clearAllMocks());

describe("leerMiEmpresa", () => {
  it("lee GET /mi-empresa y devuelve la respuesta tal cual", async () => {
    const empresa = { id: "t1", nombre: "Uno", slug: "uno", estado: "ACTIVO", techo_mensual: 0, consumo_del_mes: 3 };
    mocks.apiFetch.mockResolvedValue(empresa);
    await expect(leerMiEmpresa()).resolves.toEqual(empresa);
    expect(mocks.apiFetch).toHaveBeenCalledWith("/mi-empresa");
  });

  it("un 403 (rol que falta en la propia empresa: el AGENTE) manda a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, null, "/mi-empresa"));
    await expect(leerMiEmpresa()).rejects.toThrow("REDIRECT /sin-acceso");
  });

  it.each([401, 404, 429, 500])("un %i NO es 'sin acceso': se propaga", async (status) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "/mi-empresa"));
    await expect(leerMiEmpresa()).rejects.toMatchObject({ status });
  });

  it("un error que no es de la API (red caída) se propaga tal cual", async () => {
    mocks.apiFetch.mockRejectedValue(new Error("connect ECONNREFUSED"));
    await expect(leerMiEmpresa()).rejects.toThrow("connect ECONNREFUSED");
  });
});

it("el panel vive en /mi-empresa", () => {
  expect(RUTA_DEL_PANEL).toBe("/mi-empresa");
});
