import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({ viva: true }));
vi.mock("@/lib/sesion", () => ({
  leerSesion: async () => (sesion.viva ? { usuarioId: "u" } : null),
  adjuntarCredencial: async (h: Headers) => {
    if (sesion.viva) h.set("Authorization", "Bearer t");
    return sesion.viva;
  },
}));

import { POST as aceptar } from "./borradores/[usoId]/aceptado/route";
import { POST as borrador } from "./conversaciones/[id]/borrador/route";
import { POST as brief } from "./conversaciones/[id]/brief/route";

const ID = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const API = "http://api.local/api/v1/bandeja";
const fetchFalso = vi.fn();
const pedido = (cuerpo: unknown, headers: Record<string, string>) => new Request("http://localhost/x", { method: "POST", headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const MARCA = { "X-Bandeja": "1" };
const RUTAS = {
  brief: (cuerpo?: unknown, id = ID, h: Record<string, string> = MARCA) => brief(pedido(cuerpo, h), { params: Promise.resolve({ id }) }),
  borrador: (cuerpo?: unknown, id = ID, h: Record<string, string> = MARCA) => borrador(pedido(cuerpo, h), { params: Promise.resolve({ id }) }),
  aceptado: (cuerpo?: unknown, usoId = ID, h: Record<string, string> = MARCA) => aceptar(pedido(cuerpo, h), { params: Promise.resolve({ usoId }) }),
};
const todas = Object.entries(RUTAS);

beforeEach(() => {
  sesion.viva = true;
  process.env.API_URL = "http://api.local/api/v1";
  fetchFalso.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchFalso);
});

describe("rutas de la IA en la conversación", () => {
  it.each(todas)("%s: sin sesión 401, id no UUID 400, sin la marca 403 y con otra persona 401, sin llamar a la API", async (_, ruta) => {
    expect((await ruta(undefined, "../x")).status).toBe(400);
    expect((await ruta(undefined, ID, {})).status).toBe(403);
    const otra = await ruta(undefined, ID, { ...MARCA, "X-Bandeja-Persona": "otra" });
    expect([otra.status, otra.headers.get("x-bandeja-otra-persona")]).toEqual([401, "1"]);
    sesion.viva = false;
    expect((await ruta()).status).toBe(401);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("el brief no lleva cuerpo y devuelve el de la API", async () => {
    fetchFalso.mockResolvedValue(Response.json({ brief: null }));
    const r = await RUTAS.brief({ algo: 1 });
    expect(await r.json()).toEqual({ brief: null });
    const [url, init] = fetchFalso.mock.calls[0];
    expect([url, init.method, init.body]).toEqual([`${API}/conversaciones/${ID}/brief`, "POST", undefined]);
  });

  it("el borrador solo reenvía automatico e indicacion", async () => {
    await RUTAS.borrador({ automatico: true, usuarioId: "otro", texto: "x" });
    await RUTAS.borrador({ indicacion: "Confirmar el precio", tenant_id: "t" });
    expect(fetchFalso.mock.calls[0][0]).toBe(`${API}/conversaciones/${ID}/borrador`);
    expect(fetchFalso.mock.calls.map(([, i]) => JSON.parse(i.body))).toEqual([{ automatico: true }, { indicacion: "Confirmar el precio" }]);
  });

  it.each([[{ automatico: "sí" }], [{ indicacion: 3 }], [{ indicacion: "x".repeat(301) }]])("el borrador con un cuerpo inválido da 400: %j", async (cuerpo) => {
    expect((await RUTAS.borrador(cuerpo)).status).toBe(400);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("aceptado avisa a la API y devuelve 204", async () => {
    expect((await RUTAS.aceptado()).status).toBe(204);
    expect(fetchFalso.mock.calls[0][0]).toBe(`${API}/borradores/${ID}/aceptado`);
  });

  it("de un error de la API salen el status y el código, nada más", async () => {
    fetchFalso.mockResolvedValue(Response.json({ codigo: "SIN_TECHO", interno: "x" }, { status: 409 }));
    const r = await RUTAS.borrador({});
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ codigo: "SIN_TECHO" });
  });
});
