import { beforeEach, describe, expect, it, vi } from "vitest";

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
import { editarEmpresa, reactivarEmpresa, suspenderEmpresa } from "./acciones";

const T = "11111111-1111-4111-8111-111111111111";
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
  mocks.apiFetch.mockResolvedValue(undefined);
});

describe("editarEmpresa", () => {
  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(editarEmpresa(T, {}, form({ nombre: "X" }))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("exige el nombre y devuelve lo escrito", async () => {
    const r = await editarEmpresa(T, {}, form({ nombre: "  ", ruc: "80-1" }));
    expect(r.error).toContain("nombre");
    expect(r.valores).toEqual({ nombre: "", ruc: "80-1" });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("manda PATCH sólo con nombre y ruc (nunca el slug) y vuelve a la ficha", async () => {
    await expect(editarEmpresa(T, {}, form({ nombre: " Nueva ", ruc: "80123-4", slug: "otro" }))).rejects.toThrow(`REDIRECT /empresas/${T}?r=editada`);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}`, { method: "PATCH", body: JSON.stringify({ nombre: "Nueva", ruc: "80123-4" }) });
  });
  it("un 409 de la API se muestra con su mensaje", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "Ya existe una empresa con ese RUC" }, "/x"));
    await expect(editarEmpresa(T, {}, form({ nombre: "X" }))).resolves.toMatchObject({ error: "Ya existe una empresa con ese RUC" });
  });
  it("un id que no es UUID no llega a la API", async () => {
    await expect(editarEmpresa("../x", {}, form({ nombre: "X" }))).resolves.toMatchObject({ error: expect.stringContaining("no existe") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("suspenderEmpresa", () => {
  it("el motivo es obligatorio: sin él no se llama a la API", async () => {
    await expect(suspenderEmpresa(T, {}, form({ motivo: " a " }))).resolves.toMatchObject({ error: expect.stringContaining("motivo") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("manda el motivo recortado y devuelve ok", async () => {
    await expect(suspenderEmpresa(T, {}, form({ motivo: "  falta de pago  " }))).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/suspender`, { method: "POST", body: JSON.stringify({ motivo: "falta de pago" }) });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${T}`);
  });
  it("un 500 da un texto propio, no el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "boom interno" }, "/x"));
    const r = await suspenderEmpresa(T, {}, form({ motivo: "falta de pago" }));
    expect(r.error).toContain("No pudimos suspender");
    expect(r.error).not.toContain("boom");
  });
  it("un 404 dice que la empresa ya no existe", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/x"));
    await expect(suspenderEmpresa(T, {}, form({ motivo: "falta de pago" }))).resolves.toMatchObject({ error: expect.stringContaining("ya no existe") });
  });
});

describe("reactivarEmpresa", () => {
  it("hace POST sin cuerpo y devuelve ok", async () => {
    await expect(reactivarEmpresa(T, {}, new FormData())).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/reactivar`, { method: "POST" });
  });
});
