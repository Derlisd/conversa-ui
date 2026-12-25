import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "next-action": "x" }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { leerBandeja, leerEstadoIa } from "@/lib/bandeja/ajustes";
import * as general from "./acciones";
import * as etiquetas from "./etiquetas/acciones";
import * as panel from "./panel/acciones";
import * as respuestas from "./respuestas/acciones";
import * as resultados from "./resultados/acciones";
import * as vistasDeEmpresa from "./vistas/acciones";

const { cambiarModoAction, guardarAjustesAction } = general;
const { eliminarEtiquetaAction } = etiquetas;
const { guardarTarjetasAction } = panel;

const YO = "e:u";
const cuerpoMandado = () => JSON.parse(mocks.apiFetch.mock.calls[0][1].body);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
  mocks.apiFetch.mockResolvedValue({});
});

describe("acciones de los ajustes", () => {
  it("guardar permisos manda solo los permisos, nunca el modo ni las tarjetas", async () => {
    await guardarAjustesAction(YO, { agente_puede_tomar: false, modo: "CONECTA", tarjetas: [] } as never);
    expect(mocks.apiFetch.mock.calls[0][0]).toBe("/bandeja/ajustes");
    expect(cuerpoMandado()).toEqual({ agente_puede_tomar: false });
  });

  it("cambiar el modo manda solo el modo", async () => {
    const r = await cambiarModoAction(YO, "CONECTA");
    expect(cuerpoMandado()).toEqual({ modo: "CONECTA" });
    expect(r.hecho).toBeTruthy();
  });

  it("un modo que no existe no llega a la API", async () => {
    expect((await cambiarModoAction(YO, "OTRO" as never)).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("si la API se niega, se muestra su motivo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "No se puede todavía." }, "/bandeja/ajustes"));
    expect(await cambiarModoAction(YO, "CONECTA")).toEqual({ error: "No se puede todavía." });
  });

  it("403 va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Rol insuficiente para este endpoint." }, "/bandeja/ajustes"));
    await expect(guardarAjustesAction(YO, { ia_activa: false })).rejects.toThrow("REDIRECT /sin-acceso");
    await expect(leerBandeja("ajustes")).rejects.toThrow("REDIRECT /sin-acceso");
  });

  it("401 al leer va a /mi-empresa", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(401, null, "/bandeja/ajustes"));
    await expect(leerBandeja("ajustes")).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("si el estado de la IA no existe (404) o falla, no hay aviso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/bandeja/ajustes/ia"));
    expect(await leerEstadoIa()).toBeNull();
    mocks.apiFetch.mockResolvedValue({ estado: "ALGO_NUEVO", sin_tope: true });
    expect(await leerEstadoIa()).toEqual({ estado: null, sinTope: true });
    mocks.apiFetch.mockResolvedValue({ estado: "APAGADA_EN_SERVIDOR", sin_tope: false });
    expect(await leerEstadoIa()).toEqual({ estado: "APAGADA_EN_SERVIDOR", sinTope: false });
    mocks.apiFetch.mockResolvedValue({ estado: "SIN_TECHO" });
    expect(await leerEstadoIa()).toEqual({ estado: "SIN_TECHO", sinTope: false });
  });
});

describe("guardar el panel", () => {
  const vistas = [{ clave: "cliente" as const, activa: true }];
  const nuevas = [{ clave: "cliente" as const, activa: false }];

  it("si cambió desde que se abrió no guarda, avisa y relee", async () => {
    mocks.apiFetch.mockResolvedValue({ tarjetas: [{ clave: "cliente", activa: false }] });
    const r = await guardarTarjetasAction(YO, nuevas, vistas);
    expect(r.error).toContain("Alguien cambió");
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ajustes-bandeja/panel");
  });

  it("si sigue igual, manda la lista completa", async () => {
    mocks.apiFetch.mockResolvedValue({ tarjetas: vistas });
    expect((await guardarTarjetasAction(YO, nuevas, vistas)).hecho).toBeTruthy();
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).toEqual({ tarjetas: nuevas });
  });
});

describe("borrar algo que ya borró otra persona", () => {
  it("muestra el motivo y relee la lista", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "La etiqueta no existe." }, "/bandeja/etiquetas"));
    expect(await eliminarEtiquetaAction(YO, "11111111-1111-4111-8111-111111111111")).toEqual({ error: "La etiqueta no existe." });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ajustes-bandeja/etiquetas");
  });
});

describe("una pantalla dibujada para otra empresa u otra persona", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const datos = { nombre: "x", color: "#2563eb", atajo: "x", titulo: "x", texto: "x", orden: 1, equipo_id: null, filtros: {}, orden_lista: "recientes" };
  /** Las que no tienen la forma de los catálogos: `(datos)`, `(id, datos)` o `(id)`. */
  const ARGUMENTOS: Record<string, unknown[]> = { guardarAjustesAction: [{ ia_activa: true }], cambiarModoAction: ["CONECTA"], guardarTarjetasAction: [[], []] };
  type Accion = (...args: unknown[]) => Promise<{ error?: string; recargar?: boolean }>;
  // Todas las que exportan los archivos: una nueva también se prueba.
  const acciones = [general, etiquetas, panel, respuestas, resultados, vistasDeEmpresa].flatMap((m) => Object.entries(m) as unknown as [string, Accion][]);

  it.each(acciones)("%s no guarda, no llama a la API y ofrece recargar", async (nombre, accion) => {
    const args = ARGUMENTOS[nombre] ?? (nombre.startsWith("crear") ? [datos] : [ID, datos]);
    for (const persona of ["otra:u", "e:otra", "", undefined]) {
      const r = await accion(persona, ...args);
      expect(r).toEqual({ error: expect.stringMatching(/otra empresa.*Recargá/), recargar: true });
    }
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
