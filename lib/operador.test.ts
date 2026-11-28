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

  it("un 429 (throttle de /operador/*) manda a /limite, que lo nombra, y no a la pantalla genérica de error", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toThrow("REDIRECT /limite");
  });

  it.each([401, 500])("un %i NO es 'sin acceso': se propaga para que la pantalla diga que falló", async (status) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "/operador/tablero"));
    await expect(leerTablero()).rejects.toMatchObject({ status });
  });

  it("un error que no es de la API (red caída) se propaga tal cual", async () => {
    mocks.apiFetch.mockRejectedValue(new TypeError("fetch failed"));
    await expect(leerTablero()).rejects.toThrow("fetch failed");
  });

  it("P2-I: pide el MES CALENDARIO (desde el día 1 de Asunción hasta ahora), no 30 días móviles", async () => {
    mocks.apiFetch.mockResolvedValue([{ id: "x" }]);
    const ahora = new Date("2026-11-28T15:00:00.000Z");
    await expect(leerTablero(ahora)).resolves.toEqual([{ id: "x" }]);
    const ruta = new URL(mocks.apiFetch.mock.calls[0][0], "http://x");
    expect(ruta.pathname).toBe("/operador/tablero");
    expect(ruta.searchParams.get("desde")).toBe("2026-11-01T03:00:00.000Z");
    expect(ruta.searchParams.get("hasta")).toBe("2026-11-28T15:00:00.000Z");
  });
});
