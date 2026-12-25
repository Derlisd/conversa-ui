import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({ viva: true }));
vi.mock("@/lib/sesion", () => ({
  leerSesion: async () => (sesion.viva ? { usuarioId: "u", tenantId: "e" } : null),
  adjuntarCredencial: async (h: Headers) => {
    if (sesion.viva) h.set("Authorization", "Bearer t");
    return sesion.viva;
  },
}));

import { POST } from "./conversaciones/[id]/[senal]/route";
import { GET } from "./senales/route";

const fetchFalso = vi.fn();
const ID = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const enviar = (senal: string, cuerpo: unknown = {}, id = ID, headers: Record<string, string> = { "X-Bandeja": "1" }) =>
  POST(new Request("http://localhost/x", { method: "POST", headers, body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id, senal }) });
const consultar = (q: string) => GET(new Request(`http://localhost/bandeja/api/senales${q}`));

beforeEach(() => {
  sesion.viva = true;
  process.env.API_URL = "http://api.local/api/v1";
  fetchFalso.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchFalso);
});

describe("POST /bandeja/api/conversaciones/:id/:senal", () => {
  it.each(["viendo", "escribiendo"])("reenvía %s y devuelve 204", async (senal) => {
    expect((await enviar(senal)).status).toBe(204);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe(`http://api.local/api/v1/bandeja/conversaciones/${ID}/${senal}`);
    expect(init.method).toBe("POST");
  });

  it("solo reenvía activo, y solo si es booleano", async () => {
    await enviar("viendo", { activo: false, usuarioId: "otro" });
    expect(fetchFalso.mock.calls[0][1].body).toBe('{"activo":false}');
    await enviar("viendo");
    expect(fetchFalso.mock.calls[1][1].body).toBe("{}");
  });

  it("un activo que no es booleano da 400 y no llama a la API", async () => {
    expect((await enviar("viendo", { activo: "no" })).status).toBe(400);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("otra señal da 404 y un id que no es UUID da 400, sin llamar a la API", async () => {
    expect((await enviar("borrar")).status).toBe(404);
    expect((await enviar("viendo", {}, "../x")).status).toBe(400);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it.each(["viendo", "escribiendo"])("%s sin la marca X-Bandeja da 403 y no llama a la API", async (senal) => {
    expect((await enviar(senal, {}, ID, {})).status).toBe(403);
    expect((await enviar(senal, {}, ID, { "X-Bandeja": "0" })).status).toBe(403);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin sesión 401 y no llama a la API", async () => {
    sesion.viva = false;
    expect((await enviar("viendo")).status).toBe(401);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("conserva el status y el código de un error de la API", async () => {
    fetchFalso.mockResolvedValue(Response.json({ codigo: "SIN_PERMISO", interno: "x" }, { status: 403 }));
    const r = await enviar("escribiendo");
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ codigo: "SIN_PERMISO" });
  });
});

it.each(["e:otra", "otra:u"])("con la sesión de otra persona o de otra empresa (%s) no se publica ni se lee ninguna señal", async (ajena) => {
  const headers = { "X-Bandeja": "1", "X-Bandeja-Persona": ajena };
  for (const r of [await enviar("viendo", {}, ID, headers), await GET(new Request(`http://localhost/bandeja/api/senales?conversaciones=${ID}`, { headers }))]) {
    expect([r.status, r.headers.get("x-bandeja-otra-persona")]).toEqual([401, "1"]);
  }
  expect(fetchFalso).not.toHaveBeenCalled();
  expect((await enviar("viendo", {}, ID, { ...headers, "X-Bandeja-Persona": "e:u" })).status).toBe(204);
});

describe("GET /bandeja/api/senales", () => {
  it("reenvía los ids y devuelve el JSON de la API", async () => {
    const respuesta = { [ID]: { viendo: ["u"], escribiendo: [] } };
    fetchFalso.mockResolvedValue(Response.json(respuesta));
    const r = await consultar(`?conversaciones=${ID},${ID}`);
    expect(await r.json()).toEqual(respuesta);
    expect(fetchFalso.mock.calls[0][0]).toBe(`http://api.local/api/v1/bandeja/senales?conversaciones=${ID},${ID}`);
  });

  it("sin ids, con un id inválido o con más de 100 da 400", async () => {
    for (const q of ["", "?conversaciones=", `?conversaciones=${ID},x`, `?conversaciones=${Array(101).fill(ID).join(",")}`]) {
      expect((await consultar(q)).status).toBe(400);
    }
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin sesión 401 y no llama a la API", async () => {
    sesion.viva = false;
    expect((await consultar(`?conversaciones=${ID}`)).status).toBe(401);
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});
