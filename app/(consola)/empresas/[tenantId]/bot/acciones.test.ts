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
import { guardarBotDeEmpresa } from "./acciones";

const T = "11111111-1111-4111-8111-111111111111";
const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
  mocks.apiFetch.mockResolvedValue({});
});

describe("guardarBotDeEmpresa", () => {
  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(guardarBotDeEmpresa(T, {}, form([]))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un id que no es UUID no llega a la API", async () => {
    const r = await guardarBotDeEmpresa("x", {}, form([]));
    expect(r.error).toContain("ya no existe");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("arma el PUT a la ruta del operador con el mismo cuerpo del panel, incluido el tope", async () => {
    const r = await guardarBotDeEmpresa(T, {}, form([["activo", "on"], ["rubro", "COMERCIO"], ["max_pedidos_24h", "7"], ["herramienta", "buscar_productos"]]));
    expect(r).toEqual({ guardado: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/bot`, {
      method: "PUT",
      body: JSON.stringify({ activo: true, rubro: "COMERCIO", instrucciones: "", informacion: "", horario: {}, herramientas: ["buscar_productos"], max_pedidos_24h: 7 }),
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${T}/bot`);
  });
  it("un tope fuera de 1–20 se rechaza sin llamar a la API", async () => {
    const r = await guardarBotDeEmpresa(T, {}, form([["max_pedidos_24h", "30"]]));
    expect(r.error).toContain("entre 1 y 20");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("el 400 de la API muestra su mensaje; otros fallos, un texto neutro", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: ["rubro inválido"] }, "/x"));
    expect((await guardarBotDeEmpresa(T, {}, form([]))).error).toBe("rubro inválido");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, null, "/x"));
    expect((await guardarBotDeEmpresa(T, {}, form([]))).error).toContain("No pudimos guardar");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
  it("las habilidades viajan igual que en el panel", async () => {
    await guardarBotDeEmpresa(T, {}, form([["hab_condiciones_comerciales_activa", "on"], ["hab_condiciones_comerciales_libertad", "HACE"], ["hab_cuotas_libertad", "INFORMA"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).habilidades).toEqual({ condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: false, libertad: "INFORMA" } });
  });
});
