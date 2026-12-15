import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));

import { ErrorApi } from "@/lib/api";
import { GET } from "./route";

const pedir = (mes: string | null = "2026-11") => GET(new Request(`http://x/costos-empresas/exportar${mes === null ? "" : `?mes=${mes}`}`));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
});

describe("GET /costos-empresas/exportar", () => {
  it("sin sesión no devuelve datos ni llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    const r = await pedir();
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain("Empresa");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("con una sesión que no es de operador (la API da 404) tampoco devuelve datos", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "Not Found" }, "/x"));
    const r = await pedir();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("No encontrado");
  });
  it("un mes inválido es 400 y no llama a la API", async () => {
    expect((await pedir("2026-13")).status).toBe(400);
    expect((await pedir(null)).status).toBe(400);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("devuelve el CSV con BOM, como descarga y sin caché", async () => {
    mocks.apiFetch.mockResolvedValue("Mes;Empresa\r\n2026-11;Acme\r\n");
    const r = await pedir();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/csv");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="costos-2026-11.csv"');
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-parcial")).toBe("false");
    // `text()` descarta el BOM al decodificar: se mira en los bytes, que es lo que recibe el navegador.
    expect([...new Uint8Array(await r.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
  it("marca como parcial lo que empieza con «Parcial hasta»", async () => {
    mocks.apiFetch.mockResolvedValue("Parcial hasta 2026-12-15T12:00:00.000Z\r\nMes;Empresa\r\n");
    expect((await pedir("2026-12")).headers.get("x-parcial")).toBe("true");
  });
  it("un 429 se dice sin tratar el límite como inexistente", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(429, {}, "/x"));
    expect((await pedir()).status).toBe(429);
  });
});
