import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { activarAction, guardarConfigAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
};
const base = { memoria_dias: "30", politica_ausencia: "ESPERAR", sla_accion: "AVISAR", equipo_defecto_id: "", sla_minutos: "", tope_abiertas_por_persona: "", transicion_hasta: "" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("activarAction", () => {
  it("con `faltan` dice cada requisito en texto", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: "x", faltan: ["webhook_cuenta", "verificado_en"] }, "/mi-empresa/ruteo/activar"));
    const r = await activarAction(YO);
    expect(r.error).toContain("Se registra solo al activar");
    expect(r.error).toContain("mové una conversación en Chatwoot");
  });
  it("activa y relee la pantalla", async () => {
    mocks.apiFetch.mockResolvedValue({ activo: true });
    expect(await activarAction(YO)).toEqual({ hecho: "Activamos el ruteo." });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ruteo");
  });
  it("409 (servidor sin ruteo) muestra el texto de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "El ruteo no está habilitado en este servidor." }, "/x"));
    expect((await activarAction(YO)).error).toBe("El ruteo no está habilitado en este servidor.");
  });
});

describe("guardarConfigAction", () => {
  it("manda la config sin `activo` y con los booleanos de las casillas", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarConfigAction(YO, {}, form({ ...base, duenio_erp: "on", sla_minutos: "15" }));
    expect(r.hecho).toBeTruthy();
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/mi-empresa/ruteo/config");
    expect(init.method).toBe("PUT");
    const cuerpo = JSON.parse(init.body);
    expect(cuerpo).not.toHaveProperty("activo");
    expect(cuerpo).toMatchObject({ duenio_erp: true, por_equipo: false, sla_minutos: 15, memoria_dias: 30, equipo_defecto_id: null, tope_abiertas_por_persona: null });
  });
  it("el fin de la transición es el último segundo del día en Paraguay (-03:00)", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarConfigAction(YO, {}, form({ ...base, transicion_hasta: "2026-12-31" }));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).transicion_hasta).toBe("2027-01-01T02:59:59.000Z");
  });
  it("rangos inválidos no llaman a la API", async () => {
    expect((await guardarConfigAction(YO, {}, form({ ...base, memoria_dias: "999" }))).error).toContain("365");
    expect((await guardarConfigAction(YO, {}, form({ ...base, sla_minutos: "1" }))).error).toContain("240");
    expect((await guardarConfigAction(YO, {}, form({ ...base, tope_abiertas_por_persona: "abc" }))).error).toContain("200");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
