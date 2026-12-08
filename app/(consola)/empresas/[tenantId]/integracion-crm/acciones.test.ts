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

import { guardarIntegracionCrmDeEmpresa } from "./acciones";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const BASE: [string, string][] = [["validador", "OBSERVAR"], ["inactividad_horas", "12"], ["retencion_resumen_meses", "24"], ["retencion_transcripcion_meses", "12"], ["aviso_privacidad", ""]];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("guardarIntegracionCrmDeEmpresa", () => {
  it("el PUT va a la ruta del operador con la empresa atada", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect(await guardarIntegracionCrmDeEmpresa(ID, {}, form(BASE))).toEqual({ guardado: true });
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/operador/empresas/${ID}/integracion-crm`);
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).transcripcion).toBe(false);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${ID}/integracion-crm`);
  });
  it("un id que no es UUID no llama a la API", async () => {
    expect((await guardarIntegracionCrmDeEmpresa("x", {}, form(BASE))).error).toContain("ya no existe");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
