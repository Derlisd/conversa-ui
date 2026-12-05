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
const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "33333333-3333-4333-8333-333333333333";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

import { agregarHostAction, quitarHostAction } from "./acciones";

describe("agregarHostAction", () => {
  it("manda el host y dice cuál quedó (el que normalizó la API)", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID, host: "cdn.ejemplo.com" });
    expect(await agregarHostAction({}, form([["host", "  CDN.Ejemplo.com "]]))).toEqual({ agregado: "cdn.ejemplo.com" });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/hosts-permitidos");
    expect(JSON.parse(init.body)).toEqual({ host: "CDN.Ejemplo.com" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/hosts");
  });
  it("un host vacío no llama a la API", async () => {
    expect((await agregarHostAction({}, form([["host", " "]]))).error).toContain("host");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 400 explica el formato sin repetir el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: "detalle-inventado" }, "/hosts-permitidos"));
    const r = await agregarHostAction({}, form([["host", "https://x.com"]]));
    expect(r.error).toContain("sin https://");
    expect(JSON.stringify(r)).not.toContain("detalle-inventado");
  });
});

describe("quitarHostAction", () => {
  it("manda DELETE y relee", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await quitarHostAction(ID);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/hosts-permitidos/${ID}`, { method: "DELETE" });
  });
  it("un id que no es UUID no llega a la API y un 404 no es un error", async () => {
    await quitarHostAction("x/../y");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/hosts-permitidos/x"));
    await expect(quitarHostAction(ID)).resolves.toBeUndefined();
  });
});
