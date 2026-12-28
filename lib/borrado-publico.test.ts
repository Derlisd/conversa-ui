import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./sesion", () => ({ adjuntarCredencial: vi.fn(() => Promise.reject(new Error("no debe usarse la sesión"))) }));
import { leerPedidoDeBorrado } from "./borrado-publico";

const CODIGO = "0123456789abcdef0123456789abcdef";
const responder = (status: number, cuerpo: unknown) => {
  const f = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", f);
  vi.stubEnv("API_URL", "http://api");
  return f;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("leerPedidoDeBorrado", () => {
  it("pregunta sin credencial y acepta el código con espacios o mayúsculas", async () => {
    const pedido = { estado: "PENDIENTE", recibido_en: "2026-12-27T12:00:00Z", completado_en: null };
    const f = responder(200, pedido);
    expect(await leerPedidoDeBorrado(` ${CODIGO.toUpperCase()} `)).toEqual(pedido);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://api/publico/borrados/${CODIGO}`);
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
  });

  it("uno que no existe y uno mal formado contestan igual, y el mal formado no llega a la API", async () => {
    const f = responder(404, {});
    expect(await leerPedidoDeBorrado(CODIGO)).toBeNull();
    expect(await leerPedidoDeBorrado("../operador/empresas")).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("una falla de la API no se lee como «no existe»", async () => {
    responder(503, {});
    await expect(leerPedidoDeBorrado(CODIGO)).rejects.toThrow();
  });
});
