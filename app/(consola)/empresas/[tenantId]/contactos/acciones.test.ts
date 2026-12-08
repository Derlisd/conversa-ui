import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/navigation", () => ({ redirect: (d: string) => { throw new Error(`REDIRECT ${d}`); } }));

import { buscarContactos, suprimirContacto } from "./acciones";
import { borradoPendienteEnNovasis } from "./borrado-pendiente";

const T = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("buscarContactos", () => {
  it("llama al buscador con q, página y tamaño, y devuelve la página", async () => {
    mocks.apiFetch.mockResolvedValue({ items: [{ id: C, nombre: "Ana", telefono_mascara: "+595 9** *** 123", canal: "WHATSAPP", ultimo_mensaje_en: null }], total: 1, pagina: 2, tamanio: 10 });
    const r = await buscarContactos(T, " 0981 ", 2);
    const ruta = mocks.apiFetch.mock.calls[0][0] as string;
    expect(ruta).toContain(`/operador/empresas/${T}/contactos?`);
    expect(ruta).toContain("q=0981");
    expect(ruta).toContain("pagina=2");
    expect(r).toEqual({ datos: expect.objectContaining({ total: 1, pagina: 2 }) });
  });
  it("sin q no manda el parámetro; un id inválido no llama a la API", async () => {
    mocks.apiFetch.mockResolvedValue({ items: [], total: 0, pagina: 1, tamanio: 10 });
    await buscarContactos(T, "  ", 1);
    expect(mocks.apiFetch.mock.calls[0][0]).not.toContain("q=");
    expect("error" in (await buscarContactos("x", "a", 1))).toBe(true);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
  });
});

describe("suprimirContacto", () => {
  it("si la API dice que Novasis quedó pendiente, lo avisa", async () => {
    mocks.apiFetch.mockResolvedValue({ novasis_pendiente: true });
    const r = await suprimirContacto(T, C, {}, new FormData());
    expect(r.ok).toBe(true);
    expect(r.aviso).toContain("pendiente");
  });
  it("sin marca de pendiente, el aviso normal", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect((await suprimirContacto(T, C, {}, new FormData())).aviso).toBe("Los datos del contacto se suprimieron.");
    expect(borradoPendienteEnNovasis(null)).toBe(false);
  });
});
