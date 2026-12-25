import { beforeEach, describe, expect, it, vi } from "vitest";
import { pedir } from "./cliente";
import { avisarSenal } from "./presencia";
import { ErrorBandeja, mensajeDeError } from "./errores";

const fetchFalso = vi.fn();
beforeEach(() => {
  fetchFalso.mockReset().mockImplementation(async () => Response.json({ ok: 1 }));
  vi.stubGlobal("fetch", fetchFalso);
});

const fallo = (p: Promise<unknown>) => p.then(() => expect.fail("tenía que fallar"), (e: ErrorBandeja) => e);

describe("pedir", () => {
  it("un GET va al reenvío con la query y sin X-Bandeja", async () => {
    await expect(pedir("conversaciones", { consulta: new URLSearchParams({ p: "mias" }) })).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/bandeja/api/datos/conversaciones?p=mias");
    expect(new Headers(init.headers).has("x-bandeja")).toBe(false);
  });

  it("lo que escribe agrega X-Bandeja y manda JSON; FormData va sin Content-Type", async () => {
    await pedir("masivo", { metodo: "POST", cuerpo: { ids: [] } });
    let { headers, body } = fetchFalso.mock.calls[0][1];
    expect(new Headers(headers).get("x-bandeja")).toBe("1");
    expect(new Headers(headers).get("content-type")).toBe("application/json");
    expect(body).toBe('{"ids":[]}');
    const f = new FormData();
    await pedir("conversaciones/x/adjuntos", { metodo: "POST", cuerpo: f });
    ({ headers, body } = fetchFalso.mock.calls[1][1]);
    expect(new Headers(headers).has("content-type")).toBe(false);
    expect(body).toBe(f);
  });

  it("un 204 da undefined", async () => {
    fetchFalso.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(pedir("x", { metodo: "POST" })).resolves.toBeUndefined();
  });

  it("un error trae status, codigo, mensaje y los datos del contrato", async () => {
    fetchFalso.mockResolvedValue(Response.json({ codigo: "OTRO_RESPONDIO", message: "Ya respondió.", autor_nombre: "Persona uno", hace_s: 3 }, { status: 409 }));
    const e = await fallo(pedir("x"));
    expect(e).toBeInstanceOf(ErrorBandeja);
    expect([e.status, e.codigo, e.message]).toEqual([409, "OTRO_RESPONDIO", "Ya respondió."]);
    expect(e.extra).toEqual({ autor_nombre: "Persona uno", hace_s: 3 });
  });

  it("un error dice cuánto pidió esperar la API, en segundos o con una fecha", async () => {
    fetchFalso.mockResolvedValueOnce(Response.json({}, { status: 429, headers: { "Retry-After": "7" } }));
    expect((await fallo(pedir("contadores"))).esperaMs).toBe(7000);
    fetchFalso.mockResolvedValueOnce(Response.json({}, { status: 503, headers: { "Retry-After": new Date(Date.now() + 60_000).toUTCString() } }));
    expect((await fallo(pedir("contadores"))).esperaMs).toBeGreaterThan(50_000);
    fetchFalso.mockResolvedValueOnce(Response.json({}, { status: 503, headers: { "Retry-After": "nada" } }));
    expect((await fallo(pedir("contadores"))).esperaMs).toBe(0);
  });

  it("sin red lanza ErrorBandeja con status 0 y deja pasar AbortError", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fetch failed"));
    expect((await fallo(pedir("x"))).status).toBe(0);
    fetchFalso.mockRejectedValue(new DOMException("abortado", "AbortError"));
    await expect(pedir("x", { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("un aborto con motivo propio tampoco es «Sin conexión»", async () => {
    const motivo = new Error("cambió de conversación");
    fetchFalso.mockRejectedValue(motivo);
    await expect(pedir("x", { signal: AbortSignal.abort(motivo) })).rejects.toBe(motivo);
  });

  it("una respuesta redirigida o que no es JSON es status 401", async () => {
    const redirigida = Response.json({});
    Object.defineProperty(redirigida, "redirected", { value: true });
    fetchFalso.mockResolvedValue(redirigida);
    expect((await fallo(pedir("x"))).status).toBe(401);
    fetchFalso.mockResolvedValue(new Response("<html>entrar</html>", { headers: { "content-type": "text/html" } }));
    expect((await fallo(pedir("x"))).status).toBe(401);
  });

  it("un error sin JSON conserva su status (un 502 del proxy de delante no es «sesión vencida»)", async () => {
    fetchFalso.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));
    expect((await fallo(pedir("x"))).status).toBe(502);
  });
});

describe("mensajeDeError", () => {
  const e = (status: number, message = "") => new ErrorBandeja(status, null, message);
  const GENERICO = "Algo salió mal. Probá de nuevo.";
  it.each([
    [e(401, "Unauthorized"), "Tu sesión venció. Volvé a entrar."],
    [e(0), "Sin conexión. Probá de nuevo."],
    [e(409, "La conversación está cerrada."), "La conversación está cerrada."],
    [e(429, "ThrottlerException: Too Many Requests"), "Demasiados pedidos seguidos. Esperá un momento y probá de nuevo."],
    [e(500, "Internal server error"), GENERICO],
    [e(413), "El archivo es demasiado grande."],
    [e(502), GENERICO],
    [new Error("interno"), GENERICO],
    [new ErrorBandeja(404, null, "Cannot POST /api/v1/bandeja/conversaciones/x/deshacer-cierre"), "Esto todavía no está disponible. Probá más tarde."],
    [new ErrorBandeja(404, null, "Equipo no encontrado"), "Equipo no encontrado"],
  ])("%s -> %s", (error, texto) => expect(mensajeDeError(error)).toBe(texto));
});

describe("avisarSenal", () => {
  it.each(["viendo", "escribiendo"] as const)("manda %s con X-Bandeja", async (senal) => {
    fetchFalso.mockResolvedValue(new Response(null, { status: 204 }));
    await avisarSenal("c1", senal, false);
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe(`/bandeja/api/conversaciones/c1/${senal}`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("x-bandeja")).toBe("1");
    expect(init.body).toBe('{"activo":false}');
  });

  it("nunca lanza: una señal que se pierde no molesta a nadie", async () => {
    fetchFalso.mockRejectedValue(new TypeError("sin red"));
    await expect(avisarSenal("c1", "viendo")).resolves.toBeUndefined();
  });
});
