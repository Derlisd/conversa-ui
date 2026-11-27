import { beforeEach, describe, expect, it, vi } from "vitest";

/** Ruling P2-G: el mapeo 404 -> /sin-acceso es puro; se prueba sin gastar un login. */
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
import { leerTablero } from "./operador";

beforeEach(() => vi.clearAllMocks());

describe("leerTablero", () => {
  it("un 404 con sesión viva manda a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toThrow("REDIRECT /sin-acceso");
  });

  it.each([401, 429, 500])("un %i NO es 'sin acceso': se propaga para que la pantalla diga que falló", async (status) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toMatchObject({ status });
  });

  it("un error que no es de la API (red caída) se propaga tal cual", async () => {
    mocks.apiFetch.mockRejectedValue(new TypeError("fetch failed"));
    await expect(leerTablero()).rejects.toThrow("fetch failed");
  });

  it("pide el tablero sin parámetros y devuelve las filas", async () => {
    mocks.apiFetch.mockResolvedValue([{ id: "x" }]);
    await expect(leerTablero()).resolves.toEqual([{ id: "x" }]);
    expect(mocks.apiFetch).toHaveBeenCalledWith("/operador/tablero");
  });
});
