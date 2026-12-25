import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { leerBandeja, leerEstadoIa } from "@/lib/bandeja/ajustes";
import { cambiarModoAction, guardarAjustesAction } from "./acciones";
import { eliminarEtiquetaAction } from "./etiquetas/acciones";
import { guardarTarjetasAction } from "./panel/acciones";

const cuerpoMandado = () => JSON.parse(mocks.apiFetch.mock.calls[0][1].body);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
  mocks.apiFetch.mockResolvedValue({});
});

describe("acciones de los ajustes", () => {
  it("guardar permisos manda solo los permisos, nunca el modo ni las tarjetas", async () => {
    await guardarAjustesAction({ agente_puede_tomar: false, modo: "CONECTA", tarjetas: [] } as never);
    expect(mocks.apiFetch.mock.calls[0][0]).toBe("/bandeja/ajustes");
    expect(cuerpoMandado()).toEqual({ agente_puede_tomar: false });
  });

  it("cambiar el modo manda solo el modo", async () => {
    const r = await cambiarModoAction("CONECTA");
    expect(cuerpoMandado()).toEqual({ modo: "CONECTA" });
    expect(r.hecho).toBeTruthy();
  });

  it("un modo que no existe no llega a la API", async () => {
    expect((await cambiarModoAction("OTRO" as never)).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("si la API se niega, se muestra su motivo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "No se puede todavía." }, "/bandeja/ajustes"));
    expect(await cambiarModoAction("CONECTA")).toEqual({ error: "No se puede todavía." });
  });

  it("403 va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Rol insuficiente para este endpoint." }, "/bandeja/ajustes"));
    await expect(guardarAjustesAction({ ia_activa: false })).rejects.toThrow("REDIRECT /sin-acceso");
    await expect(leerBandeja("ajustes")).rejects.toThrow("REDIRECT /sin-acceso");
  });

  it("401 al leer va a /mi-empresa", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(401, null, "/bandeja/ajustes"));
    await expect(leerBandeja("ajustes")).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("si el estado de la IA no existe (404) o falla, no hay aviso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/bandeja/ajustes/ia"));
    expect(await leerEstadoIa()).toBeNull();
    mocks.apiFetch.mockResolvedValue({ estado: "ALGO_NUEVO" });
    expect(await leerEstadoIa()).toBeNull();
    mocks.apiFetch.mockResolvedValue({ estado: "SIN_TECHO" });
    expect(await leerEstadoIa()).toBe("SIN_TECHO");
  });
});

describe("guardar el panel", () => {
  const vistas = [{ clave: "cliente" as const, activa: true }];
  const nuevas = [{ clave: "cliente" as const, activa: false }];

  it("si cambió desde que se abrió no guarda, avisa y relee", async () => {
    mocks.apiFetch.mockResolvedValue({ tarjetas: [{ clave: "cliente", activa: false }] });
    const r = await guardarTarjetasAction(nuevas, vistas);
    expect(r.error).toContain("Alguien cambió");
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ajustes-bandeja/panel");
  });

  it("si sigue igual, manda la lista completa", async () => {
    mocks.apiFetch.mockResolvedValue({ tarjetas: vistas });
    expect((await guardarTarjetasAction(nuevas, vistas)).hecho).toBeTruthy();
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).toEqual({ tarjetas: nuevas });
  });
});

describe("borrar algo que ya borró otra persona", () => {
  it("muestra el motivo y relee la lista", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "La etiqueta no existe." }, "/bandeja/etiquetas"));
    expect(await eliminarEtiquetaAction("11111111-1111-4111-8111-111111111111")).toEqual({ error: "La etiqueta no existe." });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ajustes-bandeja/etiquetas");
  });
});
