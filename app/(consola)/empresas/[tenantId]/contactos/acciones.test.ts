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
  const escrito = (texto: string) => {
    const f = new FormData();
    f.set("confirmacion", texto);
    return f;
  };
  it("sin escribir BORRAR no llama a la API", async () => {
    expect((await suprimirContacto(T, C, {}, escrito("borrar"))).error).toContain("BORRAR");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("dice lo que quedó pendiente afuera", async () => {
    mocks.apiFetch.mockResolvedValue({ archivos_pendientes: true, chatwoot_pendiente: true, novasis_pendiente: true });
    const r = await suprimirContacto(T, C, {}, escrito("BORRAR"));
    expect(r.aviso).toBe("Los datos se borraron en Conecta. Todavía falta borrar los archivos (fotos, audios y documentos), la copia en Chatwoot y la copia en Novasis. Se reintenta solo; si la conexión con Chatwoot está apagada, hay que prenderla.");
  });
  it("si la API dice que Chatwoot está apagado, no promete que sale solo", async () => {
    mocks.apiFetch.mockResolvedValue({ chatwoot_pendiente: true, chatwoot_apagado: true });
    expect((await suprimirContacto(T, C, {}, escrito("BORRAR"))).aviso).toBe("Los datos se borraron en Conecta. Todavía falta borrar la copia en Chatwoot. La conexión con Chatwoot está apagada: hay que prenderla para que termine.");
  });
  it("sin nada pendiente, dice que se borró todo", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect((await suprimirContacto(T, C, {}, escrito("BORRAR"))).aviso).toBe("Los datos de la persona se borraron. No quedó nada pendiente.");
    expect(borradoPendienteEnNovasis(null)).toBe(false);
  });
});
