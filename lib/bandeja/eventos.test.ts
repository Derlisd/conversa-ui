import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conectarEventos, type OpcionesEventos } from "./eventos";

const enc = new TextEncoder();
const listo = (id: string) => `event: listo\nid: ${id}\ndata: {}\n\n`;
const bandeja = (id: string | null, conversacionId: string) =>
  `event: bandeja\n${id ? `id: ${id}\n` : ""}data: ${JSON.stringify({ tipo: "mensaje.nuevo", conversacionId })}\n\n`;

type Flujo = { url: string; signal: AbortSignal; emitir(t: string | Uint8Array): Promise<void>; cerrar(): Promise<void> };
let flujos: Flujo[] = [];
let estadosHttp: (number | "red")[] = [];
let parar: (() => void) | undefined;

const tic = () => vi.advanceTimersByTimeAsync(0);

/** `fetch` falso: cada pedido abre un flujo que la prueba maneja; abortar lo corta, como el de verdad. */
const fetchFalso = vi.fn(async (url: string, init: RequestInit) => {
  const status = estadosHttp.shift() ?? 200;
  if (status === "red") throw new TypeError("fetch failed");
  let control!: ReadableStreamDefaultController<Uint8Array>;
  const cuerpo = new ReadableStream<Uint8Array>({ start: (c) => void (control = c) });
  const signal = init.signal!;
  signal.addEventListener("abort", () => control.error(new DOMException("abort", "AbortError")));
  flujos.push({
    url,
    signal,
    emitir: async (t) => (control.enqueue(typeof t === "string" ? enc.encode(t) : t), void (await tic())),
    cerrar: async () => (control.close(), void (await tic())),
  });
  return new Response(status === 200 ? cuerpo : null, { status });
});

async function conectar(extra: Partial<OpcionesEventos> = {}) {
  const o = {
    onEvento: vi.fn<OpcionesEventos["onEvento"]>(),
    onRecargar: vi.fn<OpcionesEventos["onRecargar"]>(),
    onEstado: vi.fn<NonNullable<OpcionesEventos["onEstado"]>>(),
  };
  parar = conectarEventos({ ...o, fetch: fetchFalso as unknown as typeof fetch, azar: () => 0.5, ...extra });
  await tic();
  return o;
}

beforeEach(() => {
  vi.useFakeTimers();
  flujos = [];
  estadosHttp = [];
  fetchFalso.mockClear();
});
afterEach(() => {
  parar?.();
  vi.useRealTimers();
});

describe("conectarEventos", () => {
  it("avisa de recargar en el primer listo y en cada recargar, no en los listo siguientes", async () => {
    const o = await conectar();
    expect(flujos[0].url).toBe("/bandeja/api/eventos");
    await flujos[0].emitir(listo("ep000000.1"));
    expect(o.onRecargar).toHaveBeenCalledTimes(1);
    await flujos[0].emitir(listo("ep000000.1"));
    expect(o.onRecargar).toHaveBeenCalledTimes(1);
    await flujos[0].emitir("event: recargar\nid: ep000000.9\ndata: {}\n\n");
    expect(o.onRecargar).toHaveBeenCalledTimes(2);
    await flujos[0].cerrar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(flujos[1].url).toBe("/bandeja/api/eventos?desde=ep000000.9");
  });

  it("entrega los eventos, incluso partidos en varios trozos", async () => {
    const o = await conectar();
    const trama = bandeja("ep000000.2", "c1");
    await flujos[0].emitir(trama.slice(0, 10));
    await flujos[0].emitir(trama.slice(10, -1));
    expect(o.onEvento).not.toHaveBeenCalled();
    await flujos[0].emitir(trama.slice(-1) + bandeja(null, "c2"));
    expect(o.onEvento.mock.calls.map(([e]) => e.conversacionId)).toEqual(["c1", "c2"]);
  });

  it("no rompe una ñ cortada a la mitad ni las tramas con CRLF", async () => {
    const o = await conectar();
    const bytes = enc.encode(bandeja(null, "año").replaceAll("\n", "\r\n"));
    const corte = bytes.indexOf(0xc3) + 1;
    await flujos[0].emitir(bytes.slice(0, corte));
    await flujos[0].emitir(bytes.slice(corte));
    expect(o.onEvento).toHaveBeenCalledWith({ tipo: "mensaje.nuevo", conversacionId: "año" });
  });

  it("reconecta con desde=<último id>; una trama sin id no cambia el cursor", async () => {
    await conectar();
    await flujos[0].emitir(listo("ep000000.1") + bandeja("ep000000.2", "c1") + bandeja(null, "c1"));
    await flujos[0].cerrar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(flujos[1].url).toBe("/bandeja/api/eventos?desde=ep000000.2");
  });

  it("espera 1, 2, 4, 8, 16, 30, 30 s y vuelve a 1 s tras un listo", async () => {
    estadosHttp = [502, 503, 429, "red", 500, 502, 502];
    await conectar();
    for (const [i, s] of [1, 2, 4, 8, 16, 30, 30].entries()) {
      await vi.advanceTimersByTimeAsync(s * 1000 - 1);
      expect(fetchFalso).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchFalso).toHaveBeenCalledTimes(i + 2);
    }
    await flujos.at(-1)!.emitir(listo("ep000000.1"));
    await flujos.at(-1)!.cerrar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchFalso).toHaveBeenCalledTimes(9);
  });

  it.each([
    [0, 800],
    [1, 1200],
  ])("aplica un jitter de ±20 %% (azar %i → %i ms)", async (azar, ms) => {
    estadosHttp = [502];
    await conectar({ azar: () => azar });
    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("45 s sin ningún byte aborta y reconecta; un ping reinicia la cuenta", async () => {
    await conectar();
    await vi.advanceTimersByTimeAsync(44_000);
    await flujos[0].emitir(": ping\n\n");
    await vi.advanceTimersByTimeAsync(44_999);
    expect(flujos[0].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(flujos[0].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(flujos).toHaveLength(2);
  });

  it.each([
    [401, "sin_sesion"],
    [403, "sin_acceso"],
  ])("un %i queda en %s y no reintenta", async (status, estado) => {
    estadosHttp = [status];
    const o = await conectar();
    expect(o.onEstado).toHaveBeenLastCalledWith(estado);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("informa conectando, conectado y reconectando", async () => {
    const o = await conectar();
    await flujos[0].cerrar();
    expect(o.onEstado.mock.calls.flat()).toEqual(["conectando", "conectado", "reconectando"]);
  });

  it("la trama reemplazada queda en reemplazada y no reintenta", async () => {
    const o = await conectar();
    await flujos[0].emitir("event: reemplazada\ndata: {}\n\n" + bandeja(null, "c1"));
    expect(o.onEstado).toHaveBeenLastCalledWith("reemplazada");
    expect(o.onEvento).not.toHaveBeenCalled();
    expect(flujos[0].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("un JSON roto o un onEvento que lanza no cortan el flujo", async () => {
    const onEvento = vi.fn(() => {
      throw new Error("pantalla");
    });
    await conectar({ onEvento });
    await flujos[0].emitir("event: bandeja\ndata: {roto\n\nevent: bandeja\ndata: null\n\n" + bandeja(null, "c1") + bandeja(null, "c2"));
    expect(onEvento).toHaveBeenCalledTimes(2);
    expect(flujos[0].signal.aborted).toBe(false);
  });

  it("desconectar aborta y no deja temporizadores", async () => {
    await conectar();
    parar!();
    await tic();
    expect(flujos[0].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("desconectar durante la espera tampoco deja temporizadores", async () => {
    estadosHttp = [502];
    await conectar();
    parar!();
    expect(vi.getTimerCount()).toBe(0);
  });
});
