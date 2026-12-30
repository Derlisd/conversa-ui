import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
  unstable_rethrow: () => {},
}));

import { ErrorApi } from "@/lib/api";
import { activarCategoriaAction, guardarAjustesDeGuiaAction, guardarGuiaAction, sugerirGuiaAction } from "./acciones";

const YO = "e:u";
const falla = (status: number, cuerpo: unknown = {}, reintentar: string | null = null) => mocks.apiFetch.mockRejectedValue(new ErrorApi(status, cuerpo, "/panel/bot/guia", reintentar));
const llamadas = () => mocks.apiFetch.mock.calls.map(([ruta, init]) => [init.method, ruta, init.body && JSON.parse(init.body)]);
const DATOS = { preguntas: [" ¿Para quién es? ", ""], priorizar: "OFERTA" as const, consejo: "" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
  mocks.apiFetch.mockResolvedValue({});
});

describe("acciones de la guía de venta", () => {
  it("guarda limpio y relee la pantalla", async () => {
    expect((await guardarGuiaAction(YO, "12", DATOS)).hecho).toBeDefined();
    expect(llamadas()).toEqual([["PATCH", "/panel/bot/guia/12", { preguntas: ["¿Para quién es?"], priorizar: "OFERTA", consejo: null }]]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/bot/guia");
  });
  it("desde el borrador: guarda, enciende y descarta el borrador", async () => {
    await guardarGuiaAction(YO, "general", DATOS, true);
    expect(llamadas().map(([m, r]) => [m, r])).toEqual([["PATCH", "/panel/bot/guia/general"], ["DELETE", "/panel/bot/guia/general/sugerida"]]);
    expect(llamadas()[0][2]).toMatchObject({ activa: true });
  });
  it("si no se pudo descartar lo dice sin perder lo guardado", async () => {
    mocks.apiFetch.mockResolvedValueOnce({}).mockRejectedValueOnce(new ErrorApi(500, {}, "/x"));
    expect((await guardarGuiaAction(YO, "1", DATOS, true)).hecho).toContain("no se pudo descartar");
  });
  it("sugerir manda la clave o nada", async () => {
    await sugerirGuiaAction(YO);
    await sugerirGuiaAction(YO, "7");
    expect(llamadas().map(([, r, c]) => [r, c])).toEqual([["/panel/bot/guia/sugerir", {}], ["/panel/bot/guia/sugerir", { clave: "7" }]]);
  });
  it("no arma URLs con claves raras ni manda ajustes inválidos", async () => {
    expect((await activarCategoriaAction(YO, "../x", true)).error).toBeDefined();
    expect((await guardarAjustesDeGuiaAction(YO, { max_opciones: 9, preguntar_antes: true, max_preguntas: 1 })).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("429 ESPERAR dice cuándo volver", async () => {
    falla(429, { codigo: "ESPERAR" }, "420");
    expect((await sugerirGuiaAction(YO)).error).toContain("en 7 min");
    falla(429, { codigo: "ESPERAR" });
    expect((await sugerirGuiaAction(YO)).error).toContain("en unos minutos");
    falla(429);
    expect((await sugerirGuiaAction(YO)).error).toContain("Demasiados intentos");
  });
  it("un 400 trae el mensaje y el campo", async () => {
    falla(400, { codigo: "GUIA", campo: "consejo", message: "El consejo no puede tener enlaces." });
    expect(await guardarGuiaAction(YO, "1", DATOS)).toEqual({ error: "El consejo no puede tener enlaces.", campo: "consejo" });
  });
  it("404 pide recargar, 403 va a sin acceso y otra persona no guarda", async () => {
    falla(404);
    expect(await activarCategoriaAction(YO, "1", true)).toMatchObject({ recargar: true });
    falla(403);
    await expect(activarCategoriaAction(YO, "1", true)).rejects.toThrow("REDIRECT /sin-acceso");
    falla(500);
    expect((await activarCategoriaAction(YO, "1", true)).error).toContain("Probá de nuevo");
  });
});
