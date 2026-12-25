import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({ viva: true }));
vi.mock("@/lib/sesion", () => ({
  leerSesion: async () => (sesion.viva ? { usuarioId: "u", tenantId: "e" } : null),
  adjuntarCredencial: async (h: Headers) => {
    if (sesion.viva) h.set("Authorization", "Bearer t");
    return sesion.viva;
  },
}));

import { GET } from "./route";

const fetchFalso = vi.fn();
const pedido = (q = "", signal?: AbortSignal) => new Request(`http://localhost/bandeja/api/eventos${q}`, { signal });

beforeEach(() => {
  sesion.viva = true;
  process.env.API_URL = "http://api.local/api/v1";
  fetchFalso.mockReset().mockImplementation(async () => new Response("x"));
  vi.stubGlobal("fetch", fetchFalso);
});

describe("GET /bandeja/api/eventos", () => {
  it("sin sesión 401 y no llama a la API", async () => {
    sesion.viva = false;
    expect((await GET(pedido())).status).toBe(401);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it.each(["e:otra", "otra:u"])("con la sesión de otra persona o de otra empresa (%s) no abre el flujo, y lo distingue de una vencida", async (ajena) => {
    const abrir = (persona: string) => GET(new Request("http://localhost/bandeja/api/eventos", { headers: { "X-Bandeja-Persona": persona } }));
    const r = await abrir(ajena);
    expect([r.status, r.headers.get("x-bandeja-otra-persona")]).toEqual([401, "1"]);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect((await abrir("e:u")).status).toBe(200);
    sesion.viva = false;
    expect((await abrir(ajena)).headers.get("x-bandeja-otra-persona")).toBeNull();
  });

  it("devuelve el cuerpo de la API sin esperar a que termine", async () => {
    const cuerpo = new ReadableStream<Uint8Array>({ start: (c) => c.enqueue(new TextEncoder().encode("event: listo\ndata: {}\n\n")) });
    fetchFalso.mockResolvedValue(new Response(cuerpo));
    const r = await GET(pedido());
    const { value } = await r.body!.getReader().read();
    expect(new TextDecoder().decode(value)).toBe("event: listo\ndata: {}\n\n");
  });

  it("cabeceras text/event-stream, no-cache, no-transform y X-Accel-Buffering: no", async () => {
    const r = await GET(pedido());
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/event-stream; charset=utf-8");
    expect(r.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(r.headers.get("x-accel-buffering")).toBe("no");
  });

  it("pide a la API con la credencial y sin caché", async () => {
    await GET(pedido());
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("http://api.local/api/v1/bandeja/eventos");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer t");
    expect(init.cache).toBe("no-store");
  });

  it("pasa desde si cumple el formato del cursor; si no, pide recargar en vez de callarlo", async () => {
    await GET(pedido("?desde=ab12cd34.57.0a1b2c3d"));
    expect(fetchFalso.mock.calls[0][0]).toBe("http://api.local/api/v1/bandeja/eventos?desde=ab12cd34.57.0a1b2c3d");
    for (const malo of ["", "x", "ab12cd34.57", "ab12cd34.57.0A1B2C3D", "AB12CD34.1", "ab12cd34.", "ab12cd34.1234567890123456", "ab12cd34.1%26a%3D1"]) {
      fetchFalso.mockClear();
      await GET(pedido(`?desde=${malo}`));
      expect(fetchFalso.mock.calls[0][0]).toBe("http://api.local/api/v1/bandeja/eventos?desde=x");
    }
  });

  it("abortar el pedido del navegador aborta el de la API", async () => {
    const control = new AbortController();
    const req = pedido("", control.signal);
    await GET(req);
    const { signal } = fetchFalso.mock.calls[0][1];
    expect(signal).toBe(req.signal);
    control.abort();
    expect(signal.aborted).toBe(true);
  });

  it.each([401, 403, 429, 503])("un %i de la API se conserva sin cuerpo", async (status) => {
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ interno: "detalle" }), { status }));
    const r = await GET(pedido());
    expect(r.status).toBe(status);
    expect(await r.text()).toBe("");
  });

  it("un 429 conserva Retry-After", async () => {
    fetchFalso.mockResolvedValue(new Response(null, { status: 429, headers: { "Retry-After": "12" } }));
    expect((await GET(pedido())).headers.get("retry-after")).toBe("12");
  });

  it("un fallo de red da 502", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fetch failed"));
    expect((await GET(pedido())).status).toBe(502);
  });
});
