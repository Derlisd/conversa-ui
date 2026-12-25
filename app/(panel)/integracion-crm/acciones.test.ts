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
import { guardarIntegracionCrmAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const BASE: [string, string][] = [["validador", "APLICAR"], ["inactividad_horas", "12"], ["retencion_resumen_meses", "24"], ["retencion_transcripcion_meses", "12"], ["aviso_privacidad", " Hola "]];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("guardarIntegracionCrmAction", () => {
  it("arma el PUT completo y revalida", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarIntegracionCrmAction(YO, {}, form([...BASE, ["resumenes", "on"]]));
    expect(r).toEqual({ guardado: true });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/panel/integracion-crm");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toMatchObject({ resumenes: true, transcripcion: false, validador: "APLICAR", inactividad_horas: 12 });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/integracion-crm");
  });
  it("sin sesión vuelve a entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(guardarIntegracionCrmAction(YO, {}, form(BASE))).rejects.toThrow("REDIRECT /entrar");
  });
  it("un rango inválido no llama a la API", async () => {
    const r = await guardarIntegracionCrmAction(YO, {}, form([...BASE.filter(([k]) => k !== "inactividad_horas"), ["inactividad_horas", "99"]]));
    expect(r.error).toContain("2 y 72");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("403 va a /sin-acceso; 400 muestra el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/panel/integracion-crm"));
    await expect(guardarIntegracionCrmAction(YO, {}, form(BASE))).rejects.toThrow("REDIRECT /sin-acceso");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: ["validador inválido"] }, "/panel/integracion-crm"));
    expect((await guardarIntegracionCrmAction(YO, {}, form(BASE))).error).toBe("validador inválido");
  });
});
