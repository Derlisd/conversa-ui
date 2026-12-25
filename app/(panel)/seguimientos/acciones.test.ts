import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { cancelarSeguimientoAction, guardarConfigAction, reactivarMotivoAction, registrarMarketingAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "6f1c1a52-0b1e-4b1a-9c53-1b2c3d4e5f60";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});
const cuerpo = () => JSON.parse(mocks.apiFetch.mock.calls[0][1].body);

describe("guardarConfigAction", () => {
  it("manda el encendido, las horas que cambiaron y el tope; las horas vacías vuelven a las habituales (null)", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarConfigAction(YO, {}, form([
      ["motivo", "CARRITO"], ["motivo_CARRITO_editable", "on"], ["motivo_CARRITO_activo", "on"], ["motivo_CARRITO_horas", "2, 20"], ["motivo_CARRITO_horas_antes", "3, 22"],
      ["motivo", "LO_PIENSA"], ["motivo_LO_PIENSA_editable", "on"], ["motivo_LO_PIENSA_activo_antes", "on"], ["motivo_LO_PIENSA_horas", ""], ["motivo_LO_PIENSA_horas_antes", "3, 22"],
      ["tope", "1"], ["tope_antes", "2"],
    ]));
    expect(r.hecho).toBeTruthy();
    expect(mocks.apiFetch.mock.calls[0][0]).toBe("/panel/seguimiento/config");
    expect(mocks.apiFetch.mock.calls[0][1].method).toBe("PUT");
    expect(cuerpo()).toEqual({
      motivos: [{ clave: "CARRITO", activo: true, intentos_horas: [2, 20] }, { clave: "LO_PIENSA", activo: false, intentos_horas: null }],
      tope_por_contacto_7d: 1,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/seguimientos");
  });
  it("lo que no cambió no viaja: guardar sin tocar el encendido ni el tope no escribe", async () => {
    const r = await guardarConfigAction(YO, {}, form([["motivo", "CARRITO"], ["motivo_CARRITO_editable", "on"], ["motivo_CARRITO_activo", "on"], ["motivo_CARRITO_activo_antes", "on"], ["motivo_CARRITO_horas", "3, 22"], ["motivo_CARRITO_horas_antes", "3, 22"], ["tope", "2"], ["tope_antes", "2"]]));
    expect(r.hecho).toMatch(/No había cambios/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un motivo pausado o no disponible no manda «activo» ni horas: guardar otra cosa no le borra las horas propias", async () => {
    mocks.apiFetch.mockResolvedValue({});
    // El campo de horas está deshabilitado y no viaja; aunque viaje el valor anterior, no es «borró las horas».
    await guardarConfigAction(YO, {}, form([["motivo", "CARRITO"], ["motivo_CARRITO_horas_antes", "5, 30"], ["tope", "1"], ["tope_antes", "2"]]));
    expect(cuerpo()).toEqual({ tope_por_contacto_7d: 1 });
    mocks.apiFetch.mockClear();
    const r = await guardarConfigAction(YO, {}, form([["motivo", "LO_PIENSA"], ["motivo_LO_PIENSA_horas", "3"], ["motivo_LO_PIENSA_horas_antes", "3, 22"]]));
    expect(r.hecho).toMatch(/No había cambios/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it.each(["60", "5, 2", "1, 2, 3, 4", "tres"])("horas inválidas «%s»: se dice antes de llamar a la API", async (horas) => {
    const r = await guardarConfigAction(YO, {}, form([["motivo", "CARRITO"], ["motivo_CARRITO_editable", "on"], ["motivo_CARRITO_horas", horas], ["motivo_CARRITO_horas_antes", "3, 22"]]));
    expect(r.error).toMatch(/1 a 3 horas/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("horario propio y vuelta al del bot", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarConfigAction(YO, {}, form([["horario_modo", "propio"], ["lun_desde", "09:00"], ["lun_hasta", "18:00"], ["mar_cerrado", "on"]]));
    expect(cuerpo()).toEqual({ horario: { lun: [{ desde: "09:00", hasta: "18:00" }] } });
    mocks.apiFetch.mockClear();
    await guardarConfigAction(YO, {}, form([["horario_modo", "bot"], ["horario_modo_antes", "propio"]]));
    expect(cuerpo()).toEqual({ horario: null });
    mocks.apiFetch.mockClear();
    expect((await guardarConfigAction(YO, {}, form([["horario_modo", "bot"], ["horario_modo_antes", "bot"]]))).hecho).toMatch(/No había cambios/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it.each([
    [[["horario_modo", "propio"], ["lun_desde", "18:00"], ["lun_hasta", "09:00"]], /anterior/],
    [[["horario_modo", "propio"], ["lun_desde", "9"], ["lun_hasta", "18:00"]], /Completá/],
    [[["horario_modo", "propio"], ["lun_cerrado", "on"]], /al menos un día/],
    [[["tope", "3"]], /1 o 2/],
  ] as [[string, string][], RegExp][])("rechaza el horario o el tope mal armado", async (campos, texto) => {
    const r = await guardarConfigAction(YO, {}, form(campos));
    expect(r.error).toMatch(texto);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("sin cambios no llama a la API", async () => {
    const r = await guardarConfigAction(YO, {}, form([]));
    expect(r.hecho).toMatch(/No había cambios/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 400 de la API se dice con su texto; un 500, con el genérico; un 403, a sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "Cada recordatorio tiene que salir entre 1 y 47 horas." }, "/x"));
    expect((await guardarConfigAction(YO, {}, form([["tope", "2"]]))).error).toBe("Cada recordatorio tiene que salir entre 1 y 47 horas.");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "boom interno" }, "/x"));
    expect((await guardarConfigAction(YO, {}, form([["tope", "2"]]))).error).toMatch(/No pudimos guardar/);
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/x"));
    await expect(guardarConfigAction(YO, {}, form([["tope", "2"]]))).rejects.toThrow("REDIRECT /sin-acceso");
  });
  it("sin sesión va a entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(guardarConfigAction(YO, {}, form([["tope", "2"]]))).rejects.toThrow("REDIRECT /entrar");
  });
});

describe("reactivarMotivoAction", () => {
  it("manda activo:true del motivo", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect((await reactivarMotivoAction(YO, "CARRITO")).hecho).toBeTruthy();
    expect(cuerpo()).toEqual({ motivos: [{ clave: "CARRITO", activo: true }] });
  });
  it("una clave rara no llega a la API", async () => {
    expect((await reactivarMotivoAction(YO, "../x")).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("cancelarSeguimientoAction", () => {
  it("cancela y relee la lista", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    expect((await cancelarSeguimientoAction(YO, ID)).hecho).toMatch(/Cancelamos/);
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/panel/seguimientos/${ID}/cancelar`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/seguimientos");
  });
  it("409 (ya terminó) y 404 (ya no estaba) no son errores: se dicen y se relee", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "Ese recordatorio ya terminó" }, "/x"));
    expect((await cancelarSeguimientoAction(YO, ID)).hecho).toMatch(/ya había terminado/);
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/x"));
    expect((await cancelarSeguimientoAction(YO, ID)).hecho).toMatch(/ya no estaba/);
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(2);
  });
  it("un id que no es UUID no llega a la API; un 500 dice el genérico", async () => {
    expect((await cancelarSeguimientoAction(YO, "abc")).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, null, "/x"));
    expect((await cancelarSeguimientoAction(YO, ID)).error).toMatch(/No pudimos cancelarlo/);
  });
});

describe("registrarMarketingAction", () => {
  it.each([
    ["OTORGADO", { consentimiento: "OTORGADO", nota: "Lo aceptó en el local" }],
    ["REVOCADO", { consentimiento: "REVOCADO", nota: "Lo aceptó en el local" }],
    ["BAJA", { baja: true, nota: "Lo aceptó en el local" }],
  ])("%s", async (accion, esperado) => {
    mocks.apiFetch.mockResolvedValue(undefined);
    const r = await registrarMarketingAction(YO, ID, {}, form([["accion", accion], ["nota", "  Lo aceptó en el local "]]));
    expect(r.hecho).toBeTruthy();
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/panel/contactos/${ID}/marketing`);
    expect(cuerpo()).toEqual(esperado);
  });
  it("sin acción, con nota corta o larga: se dice y no llama", async () => {
    expect((await registrarMarketingAction(YO, ID, {}, form([["nota", "una nota"]]))).error).toMatch(/Elegí/);
    expect((await registrarMarketingAction(YO, ID, {}, form([["accion", "BAJA"], ["nota", "hola"]]))).error).toMatch(/5 a 200/);
    expect((await registrarMarketingAction(YO, ID, {}, form([["accion", "BAJA"], ["nota", "x".repeat(201)]]))).error).toMatch(/5 a 200/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un contacto que no es de la empresa (404) se dice con palabras", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/x"));
    expect((await registrarMarketingAction(YO, ID, {}, form([["accion", "BAJA"], ["nota", "pidió la baja"]]))).error).toMatch(/ya no está/);
  });
});
