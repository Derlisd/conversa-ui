import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith("REDIRECT")) throw error;
  },
}));

import { ErrorApi } from "@/lib/api";
import { guardarBotAction } from "./acciones";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ABIERTO_LUN: [string, string][] = [["lun_desde", "08:00"], ["lun_hasta", "17:00"], ["mar_cerrado", "on"], ["mar_desde", "08:00"], ["mar_hasta", "17:00"]];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("guardarBotAction", () => {
  it("arma el PUT con el horario del día abierto y omite los cerrados", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarBotAction({}, form([["activo", "on"], ["instrucciones", "Sé amable"], ...ABIERTO_LUN]));
    expect(r).toEqual({ guardado: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith("/panel/bot", {
      method: "PUT",
      body: JSON.stringify({ activo: true, instrucciones: "Sé amable", horario: { lun: [{ desde: "08:00", hasta: "17:00" }] } }),
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/bot");
  });
  it("sin casilla activo manda activo false", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction({}, form([["instrucciones", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ activo: false, instrucciones: "", horario: {} });
  });
  it("rechaza horas inválidas o invertidas y instrucciones largas, sin llamar a la API", async () => {
    expect((await guardarBotAction({}, form([["lun_desde", "17:00"], ["lun_hasta", "08:00"]]))).error).toBeDefined();
    expect((await guardarBotAction({}, form([["lun_desde", "8"], ["lun_hasta", "17:00"]]))).error).toBeDefined();
    expect((await guardarBotAction({}, form([["instrucciones", "x".repeat(2001)]]))).error).toContain("2000");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 422 devuelve el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(422, { message: "Primero vinculá el ERP." }, "/panel/bot"));
    expect((await guardarBotAction({}, form([["activo", "on"]]))).error).toBe("Primero vinculá el ERP.");
  });
  it("sin sesión va a /entrar; 403 a /sin-acceso; 401 y 500 dan texto propio sin el cuerpo", async () => {
    mocks.leerSesion.mockResolvedValueOnce(null);
    await expect(guardarBotAction({}, form([]))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/x"));
    await expect(guardarBotAction({}, form([]))).rejects.toThrow("REDIRECT /sin-acceso");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(401, { message: "detalle-inventado" }, "/x"));
    const r = await guardarBotAction({}, form([]));
    expect(r.error).toContain("No pudimos guardar");
    expect(JSON.stringify(r)).not.toContain("detalle-inventado");
  });
});
