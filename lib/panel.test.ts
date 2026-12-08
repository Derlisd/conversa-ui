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
import { porcentajeDeTecho, nivelDeTecho } from "./alertas";
import { excesoDeTecho, leerMiEmpresa, leerMisCanales, leerMisHosts, leerMisLlaves, leerMisWebhooks, RUTA_DEL_PANEL } from "./panel";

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

it("leerMisLlaves pasa el filtro de estado a la API", async () => {
  mocks.apiFetch.mockResolvedValue([]);
  await leerMisLlaves("revocadas");
  expect(mocks.apiFetch).toHaveBeenCalledWith("/api-keys?estado=revocadas");
});

describe.each([
  ["canales", leerMisCanales, "/mi-empresa/canales"],
  ["llaves", leerMisLlaves, "/api-keys?estado=activas"],
  ["hosts", leerMisHosts, "/hosts-permitidos"],
  ["webhooks", leerMisWebhooks, "/mi-empresa/webhooks-salientes"],
] as const)("leerMis %s", (_nombre, leer, ruta) => {
  it("lee la ruta de la empresa de la sesión, sin ningún id", async () => {
    mocks.apiFetch.mockResolvedValue([]);
    await expect(leer()).resolves.toEqual([]);
    expect(mocks.apiFetch).toHaveBeenCalledWith(ruta);
  });
  it("un 403 manda a /sin-acceso, y un 401 a /mi-empresa (la empresa suspendida sólo puede leer ésa: deuda 33)", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, ruta));
    await expect(leer()).rejects.toThrow("REDIRECT /sin-acceso");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(401, null, ruta));
    await expect(leer()).rejects.toThrow("REDIRECT /mi-empresa");
  });
  it.each([404, 429, 500])("un %i se propaga", async (status) => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(status, null, ruta));
    await expect(leer()).rejects.toMatchObject({ status });
  });
});

describe("el consumo contra el techo (reusa porcentajeDeTecho y nivelDeTecho)", () => {
  it("con techo 1000 y 300 enviados muestra 30 %", () => {
    expect(porcentajeDeTecho(300, 1000)).toBe(30);
  });
  it.each([null, 0])("con techo %s es ilimitado: sin porcentaje ni exceso", (techo) => {
    expect(porcentajeDeTecho(300, techo)).toBeNull();
    expect(excesoDeTecho(300, techo)).toBeNull();
  });
  it("al 80 % lo marca, y al 100 % lo marca distinto", () => {
    expect(nivelDeTecho(80)).toBe("media");
    expect(nivelDeTecho(100)).toBe("alta");
  });
  it("pasado el 100 % el número es el real (150), sin recortar, y el exceso se dice aparte", () => {
    expect(porcentajeDeTecho(150, 100)).toBe(150);
    expect(excesoDeTecho(150, 100)).toBe(50);
  });
  it("justo en el techo o debajo no hay exceso", () => {
    expect(excesoDeTecho(100, 100)).toBeNull();
    expect(excesoDeTecho(86, 100)).toBeNull();
  });
});
