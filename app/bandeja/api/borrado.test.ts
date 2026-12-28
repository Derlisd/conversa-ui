import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./borrado/contactos/[contactoId]/route";
import { POST as confirmar } from "./borrado/pedidos/[id]/confirmar/route";
import { POST as rechazar } from "./borrado/pedidos/[id]/rechazar/route";

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/sesion", () => ({ leerSesion: async () => ({ usuarioId: "u", tenantId: "e" }), adjuntarCredencial: async () => true }));

const ID = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const req = (cuerpo?: unknown, marca = true) =>
  new Request("http://localhost/x", { method: cuerpo === undefined ? "GET" : "POST", headers: { ...(marca ? { "X-Bandeja": "1" } : {}), "X-Bandeja-Persona": "e:u" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const de = (id: string) => ({ params: Promise.resolve({ contactoId: id, id }) });
const llamada = () => [new URL(mocks.fetch.mock.calls[0][0] as string).pathname, mocks.fetch.mock.calls[0][1]?.method ?? "GET", mocks.fetch.mock.calls[0][1]?.body];

beforeEach(() => {
  process.env.API_URL = "http://api.local/api/v1";
  mocks.fetch.mockReset().mockImplementation(async () => Response.json({ borrado_en: null }));
  vi.stubGlobal("fetch", mocks.fetch);
});

describe("el borrado desde la bandeja", () => {
  it("lee, confirma y rechaza en las rutas de la empresa", async () => {
    await GET(req(), de(ID));
    expect(llamada()).toEqual([`/api/v1/mi-empresa/contactos/${ID}/borrado`, "GET", undefined]);
    mocks.fetch.mockClear();
    await POST(req({ confirmacion: "BORRAR" }), de(ID));
    expect(llamada()).toEqual([`/api/v1/mi-empresa/contactos/${ID}/borrado`, "POST", '{"confirmacion":"BORRAR"}']);
    mocks.fetch.mockClear();
    await rechazar(req({ motivo: "OTRO" }), de(ID));
    expect(llamada()).toEqual([`/api/v1/mi-empresa/borrados/${ID}/rechazar`, "POST", '{"motivo":"OTRO"}']);
  });
  it("con un pedido abierto confirma por el pedido, y el 409 llega con su código", async () => {
    mocks.fetch.mockImplementation(async () => Response.json({ codigo: "PEDIDO_YA_RESUELTO", estado: "RECHAZADA", message: "Ya se resolvió." }, { status: 409 }));
    const r = await confirmar(req({ confirmacion: "BORRAR" }), de(ID));
    expect(llamada()).toEqual([`/api/v1/mi-empresa/borrados/${ID}/confirmar`, "POST", '{"confirmacion":"BORRAR"}']);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ codigo: "PEDIDO_YA_RESUELTO" });
    mocks.fetch.mockClear();
    expect((await confirmar(req({ confirmacion: "si" }), de(ID))).status).toBe(400);
    expect((await confirmar(req({ confirmacion: "BORRAR" }, false), de(ID))).status).toBe(403);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("sin BORRAR, con un motivo de fuera, sin la marca o con un id raro no llama", async () => {
    expect((await POST(req({ confirmacion: "si" }), de(ID))).status).toBe(400);
    expect((await rechazar(req({ motivo: "texto libre" }), de(ID))).status).toBe(400);
    expect((await POST(req({ confirmacion: "BORRAR" }, false), de(ID))).status).toBe(403);
    expect((await GET(req(), de("x"))).status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
