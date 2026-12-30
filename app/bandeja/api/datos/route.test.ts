import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({ viva: true }));
vi.mock("@/lib/sesion", () => ({
  leerSesion: async () => (sesion.viva ? { usuarioId: "u", tenantId: "e" } : null),
  adjuntarCredencial: async (h: Headers) => {
    if (sesion.viva) h.set("Authorization", "Bearer TOKEN-SECRETO");
    return sesion.viva;
  },
}));

import * as ruta from "./[...ruta]/route";

type Metodo = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const fetchFalso = vi.fn();
const ID = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const BASE = "http://localhost/bandeja/api/datos/";

function pedido(metodo: Metodo, camino: string, init: RequestInit & { sinMarca?: boolean } = {}) {
  const { sinMarca, ...resto } = init;
  const headers = new Headers(resto.headers);
  if (metodo !== "GET" && !sinMarca) headers.set("X-Bandeja", "1");
  return ruta[metodo](new Request(`${BASE}${camino}`, { ...resto, method: metodo, headers }));
}

beforeEach(() => {
  sesion.viva = true;
  process.env.API_URL = "http://api.local/api/v1";
  fetchFalso.mockReset().mockImplementation(async () => Response.json({ ok: 1 }));
  vi.stubGlobal("fetch", fetchFalso);
});

const PERMITIDAS: [Metodo, string][] = [
  ...["conversaciones", "contadores", "vistas", "respuestas", "etiquetas", "resultados", "personas", "equipos", "presencia", "canales", "etapas", "tablero"].map((r): [Metodo, string] => ["GET", r]),
  ...["", "/hilo", "/panel", "/plantillas"].map((r): [Metodo, string] => ["GET", `conversaciones/${ID}${r}`]),
  ...["tomar", "asignar", "devolver-al-bot", "reabrir", "deshacer-cierre", "posponer", "resolver", "mensajes", "adjuntos", "plantilla", "notas", "leida", `respuestas/${ID}/aplicar`, `seguimientos/${ID}/cancelar`].map(
    (r): [Metodo, string] => ["POST", `conversaciones/${ID}/${r}`],
  ),
  ["POST", `conversaciones/${ID}/envios/${ID}/comprobar`],
  ["POST", `mensajes/${ID}/reintentar`],
  ["POST", "masivo"],
  ["POST", "vistas"],
  ["PUT", `conversaciones/${ID}/etiquetas`],
  ["PUT", "presencia"],
  ["PUT", `conversaciones/${ID}/etapa`],
  ["GET", `tablero/${ID}`],
  ["PATCH", `vistas/${ID}`],
  ["DELETE", `conversaciones/${ID}/posponer`],
  ["DELETE", `vistas/${ID}`],
];

describe("/bandeja/api/datos", () => {
  it("sin sesión 401 y no llama a la API", async () => {
    sesion.viva = false;
    expect((await pedido("GET", "conversaciones")).status).toBe(401);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("si en otra pestaña entró otra persona, o la misma con otra empresa, la pantalla de la anterior no lee ni escribe con esa sesión", async () => {
    for (const persona of ["e:otra", "otra:u", "u"]) {
      const headers = { "X-Bandeja-Persona": persona };
      for (const r of [
        await pedido("GET", "contadores", { headers }),
        await pedido("POST", `conversaciones/${ID}/mensajes`, { body: "{}", headers }),
        await pedido("PUT", "presencia", { body: "{}", headers }),
        await pedido("POST", "vistas", { body: "{}", headers }),
      ]) {
        expect([r.status, r.headers.get("x-bandeja-otra-persona")]).toEqual([401, "1"]);
      }
    }
    expect(fetchFalso).not.toHaveBeenCalled();
    expect((await pedido("GET", "contadores", { headers: { "X-Bandeja-Persona": "e:u" } })).status).toBe(200);
  });

  it("un error deja pasar cuánto hay que esperar para insistir", async () => {
    fetchFalso.mockResolvedValueOnce(Response.json({ message: "x" }, { status: 429, headers: { "Retry-After": "12" } }));
    const r = await pedido("GET", "contadores");
    expect([r.status, r.headers.get("retry-after")]).toEqual([429, "12"]);
  });

  it.each(PERMITIDAS)("%s %s se reenvía a la misma ruta de la API", async (metodo, camino) => {
    expect((await pedido(metodo, camino)).status).toBe(200);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe(`http://api.local/api/v1/bandeja/${camino}`);
    expect(init.method).toBe(metodo);
    expect((init.headers as Headers).get("authorization")).toBe("Bearer TOKEN-SECRETO");
  });

  it("la query pasa tal cual", async () => {
    await pedido("GET", "conversaciones?pestania=mias&etiqueta=a&etiqueta=b&q=a%2F..%20b");
    expect(fetchFalso.mock.calls[0][0]).toBe("http://api.local/api/v1/bandeja/conversaciones?pestania=mias&etiqueta=a&etiqueta=b&q=a%2F..%20b");
  });

  it.each<[Metodo, string]>([
    ["GET", "ajustes"],
    ["GET", "eventos"],
    ["GET", ""],
    ["GET", "conversaciones/"],
    ["GET", "Conversaciones"],
    ["GET", "../mi-empresa"],
    ["GET", "%2e%2e/mi-empresa"],
    ["GET", "conversaciones/%2e%2e/%2e%2e/mi-empresa"],
    ["GET", "conversaciones%2F" + ID],
    ["GET", `conversaciones/${ID}%2Fhilo`],
    ["GET", `conversaciones/${ID}/..%2F..%2Fmi-empresa`],
    ["GET", "conversaciones/123"],
    ["GET", `conversaciones/${ID}x`],
    ["GET", `conversaciones/${ID}/tomar`],
    ["POST", "conversaciones"],
    ["POST", `conversaciones/${ID}/hilo`],
    ["POST", `conversaciones/x/tomar`],
    ["PUT", `vistas/${ID}`],
    ["PATCH", "presencia"],
    ["DELETE", `conversaciones/${ID}`],
  ])("%s %s está fuera de la lista: 404 sin llamar", async (metodo, camino) => {
    expect((await pedido(metodo, camino)).status).toBe(404);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"] as const)("%s sin la cabecera X-Bandeja: 1 es 403 y no llama", async (metodo) => {
    const camino = { POST: "masivo", PUT: "presencia", PATCH: `vistas/${ID}`, DELETE: `vistas/${ID}` }[metodo];
    expect((await pedido(metodo, camino, { sinMarca: true })).status).toBe(403);
    expect((await pedido(metodo, camino, { sinMarca: true, headers: { "X-Bandeja": "0" } })).status).toBe(403);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("el cuerpo JSON llega tal cual; sin cuerpo no se manda ninguno", async () => {
    await pedido("POST", "masivo", { body: '{"ids":[]}', headers: { "Content-Type": "application/json" } });
    expect(fetchFalso.mock.calls[0][1].body).toBe('{"ids":[]}');
    expect((fetchFalso.mock.calls[0][1].headers as Headers).get("content-type")).toBe("application/json");
    await pedido("POST", `conversaciones/${ID}/reabrir`);
    expect(fetchFalso.mock.calls[1][1].body).toBeUndefined();
  });

  it("multipart llega como FormData con el archivo", async () => {
    const f = new FormData();
    f.set("archivo", new File(["hola"], "foto.png", { type: "image/png" }));
    f.set("clave_cliente", "k1");
    expect((await pedido("POST", `conversaciones/${ID}/adjuntos`, { body: f })).status).toBe(200);
    const init = fetchFalso.mock.calls[0][1];
    expect(init.body).toBeInstanceOf(FormData);
    const archivo = (init.body as FormData).get("archivo") as File;
    expect([archivo.name, archivo.type, await archivo.text()]).toEqual(["foto.png", "image/png", "hola"]);
    expect((init.headers as Headers).has("content-type")).toBe(false);
  });

  it("un pedido de más de 17 MB es 413 sin llamar; un multipart roto, 400", async () => {
    const grande = await pedido("POST", `conversaciones/${ID}/adjuntos`, { body: "x", headers: { "Content-Length": String(18 * 1024 * 1024) } });
    expect(grande.status).toBe(413);
    expect(await grande.json()).toEqual({ codigo: null, message: "El archivo es demasiado grande." });
    const roto = await pedido("POST", `conversaciones/${ID}/adjuntos`, { body: "nada", headers: { "Content-Type": "multipart/form-data; boundary=zz" } });
    expect(roto.status).toBe(400);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("sin Content-Length el tope se aplica igual mientras se lee: 413 sin llamar", async () => {
    const mega = new Uint8Array(1024 * 1024);
    let enviados = 0;
    const flujo = new ReadableStream<Uint8Array>({
      pull(c) {
        if (enviados++ < 40) c.enqueue(mega);
        else c.close();
      },
    });
    const init = { body: flujo, duplex: "half", headers: { "Content-Type": "multipart/form-data; boundary=zz" } } as RequestInit;
    expect((await pedido("POST", `conversaciones/${ID}/adjuntos`, init)).status).toBe(413);
    expect(enviados).toBeLessThan(25);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("un GET que el navegador abandona se corta también en la API", async () => {
    const control = new AbortController();
    await pedido("GET", "conversaciones", { signal: control.signal });
    const { signal } = fetchFalso.mock.calls[0][1];
    control.abort();
    expect(signal.aborted).toBe(true);
  });

  it("si la sesión vence en medio del pedido es 401, no 502", async () => {
    fetchFalso.mockImplementation(async () => {
      sesion.viva = false;
      throw new TypeError("fetch failed");
    });
    expect((await pedido("GET", "contadores")).status).toBe(401);
  });

  it("un 200 sin cuerpo de la API sale como 204", async () => {
    fetchFalso.mockResolvedValue(new Response("", { status: 200 }));
    expect((await pedido("POST", `conversaciones/${ID}/leida`)).status).toBe(204);
  });

  it("de un error conserva el status y solo los campos del contrato", async () => {
    const contrato = {
      codigo: "OTRO_RESPONDIO",
      message: "Ya respondió otra persona.",
      conversacion_id: ID,
      autor_nombre: "Persona uno",
      hace_s: 4,
      ultimo_entrante_id: null,
      asignado_a: ID,
      asignado_nombre: "Persona uno",
      estado: "ABIERTA",
      vence_en: null,
      accion: "responder",
    };
    fetchFalso.mockResolvedValue(Response.json({ ...contrato, statusCode: 409, stack: "interno", token: "SECRETO" }, { status: 409 }));
    const r = await pedido("POST", `conversaciones/${ID}/mensajes`);
    expect(r.status).toBe(409);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual(contrato);
  });

  it("un campo del contrato con un objeto adentro no pasa", async () => {
    fetchFalso.mockResolvedValue(Response.json({ codigo: "X", estado: { interno: 1 } }, { status: 409 }));
    expect(await (await pedido("GET", "contadores")).json()).toEqual({ codigo: "X" });
  });

  it("un message en lista se une en un texto; un 413 sin codigo es «El archivo es demasiado grande.»", async () => {
    fetchFalso.mockResolvedValue(Response.json({ message: ["texto es muy largo.", "Falta la clave."] }, { status: 400 }));
    expect(await (await pedido("POST", "vistas")).json()).toEqual({ codigo: null, message: "texto es muy largo. Falta la clave." });
    fetchFalso.mockResolvedValue(new Response("<html>413</html>", { status: 413, headers: { "content-type": "text/html" } }));
    expect(await (await pedido("POST", "vistas")).json()).toEqual({ codigo: null, message: "El archivo es demasiado grande." });
  });

  it("respuestas con Cache-Control no-store; 204 sin cuerpo; fallo de red 502", async () => {
    expect((await pedido("GET", "contadores")).headers.get("cache-control")).toBe("no-store");
    fetchFalso.mockResolvedValue(new Response(null, { status: 204 }));
    const vacia = await pedido("POST", `conversaciones/${ID}/leida`);
    expect([vacia.status, vacia.headers.get("cache-control"), await vacia.text()]).toEqual([204, "no-store", ""]);
    fetchFalso.mockRejectedValue(new TypeError("fetch failed: http://api.local"));
    const caida = await pedido("GET", "contadores");
    expect([caida.status, await caida.json()]).toEqual([502, { codigo: null }]);
  });
});
