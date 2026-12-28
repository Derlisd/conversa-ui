import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "@/lib/api";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "next-action": "x" }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: (d: string) => { throw new Error(`REDIRECT ${d}`); } }));

import { confirmarBorradoAction, rechazarBorradoAction, verAlcanceAction } from "./acciones";

const ID = "11111111-1111-4111-8111-111111111111";
const YO = "e:u";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
  mocks.apiFetch.mockResolvedValue({ estado: "EN_PROCESO", aviso_enviado: true });
});

describe("confirmar y rechazar", () => {
  it("confirmar manda BORRAR; rechazar, el motivo", async () => {
    await confirmarBorradoAction(YO, ID);
    expect(mocks.apiFetch).toHaveBeenLastCalledWith(`/mi-empresa/borrados/${ID}/confirmar`, { method: "POST", body: '{"confirmacion":"BORRAR"}' });
    await rechazarBorradoAction(YO, ID, "OTRO");
    expect(mocks.apiFetch).toHaveBeenLastCalledWith(`/mi-empresa/borrados/${ID}/rechazar`, { method: "POST", body: '{"motivo":"OTRO"}' });
  });
  it("si no se le pudo avisar a la persona, se dice", async () => {
    mocks.apiFetch.mockResolvedValue({ aviso_enviado: false });
    expect((await rechazarBorradoAction(YO, ID, "OTRO")).hecho).toMatch(/no pudimos avisarle/);
  });
  it("si el aviso espera a que el bot termine, no dice que falló ni que ya salió", async () => {
    mocks.apiFetch.mockResolvedValue({ aviso_enviado: false, aviso_en_espera: true });
    expect((await rechazarBorradoAction(YO, ID, "OTRO")).hecho).toMatch(/apenas termine/);
  });
  it("un motivo de fuera de la lista o un id raro no llaman a la API", async () => {
    expect((await rechazarBorradoAction(YO, ID, "Juan vive en tal lado")).error).toBeTruthy();
    expect((await confirmarBorradoAction(YO, "x")).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("ya resuelto por otra persona: se dice y la lista se relee", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { codigo: "PEDIDO_YA_RESUELTO" }, "/x"));
    expect((await confirmarBorradoAction(YO, ID)).hecho).toMatch(/ya lo resolvió/);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/borrados");
  });
  it("una falla no muestra el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "stack interno" }, "/x"));
    expect((await confirmarBorradoAction(YO, ID)).error).toBe("No pudimos hacerlo ahora. Probá de nuevo en un momento.");
  });
  it("el alcance sale del detalle", async () => {
    mocks.apiFetch.mockResolvedValue({ alcance: { conversaciones: 1, mensajes: 2, archivos: 0 } });
    expect(await verAlcanceAction(YO, ID)).toEqual({ alcance: { conversaciones: 1, mensajes: 2, archivos: 0 } });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/borrados/${ID}`);
  });
});
