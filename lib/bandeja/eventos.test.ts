import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conectarEventos, type OpcionesEventos } from "./eventos";

const enc = new TextEncoder();
const listo = (id: string) => `event: listo\nid: ${id}\ndata: {}\n\n`;
const bandeja = (id: string | null, conversacionId: string) =>
  `event: bandeja\n${id ? `id: ${id}\n` : ""}data: ${JSON.stringify({ tipo: "mensaje.nuevo", conversacionId })}\n\n`;

type Flujo = { url: string; signal: AbortSignal; emitir(t: string | Uint8Array): Promise<void>; cerrar(): Promise<void>; cortar(): Promise<void> };
let flujos: Flujo[] = [];
let estadosHttp: (number | "red" | { retryAfter: string })[] = [];
let parar: (() => void) | undefined;

const tic = () => vi.advanceTimersByTimeAsync(0);

/** `fetch` falso: cada pedido abre un flujo que la prueba maneja; abortar lo corta, como el de verdad. */
const fetchFalso = vi.fn(async (url: string, init: RequestInit) => {
  const siguiente = estadosHttp.shift() ?? 200;
  const status = typeof siguiente === "object" ? 429 : siguiente;
  if (siguiente === "red") throw new TypeError("fetch failed");
  let control!: ReadableStreamDefaultController<Uint8Array>;
  const cuerpo = new ReadableStream<Uint8Array>({ start: (c) => void (control = c) });
  const signal = init.signal!;
  signal.addEventListener("abort", () => control.error(new DOMException("abort", "AbortError")));
  flujos.push({
    url,
    signal,
    emitir: async (t) => (control.enqueue(typeof t === "string" ? enc.encode(t) : t), void (await tic())),
    cerrar: async () => (control.close(), void (await tic())),
    cortar: async () => (control.error(new TypeError("network error")), void (await tic())),
  });
  const headers: HeadersInit = typeof siguiente === "object" ? { "Retry-After": siguiente.retryAfter } : {};
  return new Response(status === 200 ? cuerpo : null, { status: status as number, headers });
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

  it("una trama solo con id mueve el cursor", async () => {
    const o = await conectar();
    await flujos[0].emitir(listo("ep000000.1.aaaaaaaa") + "id: ep000000.7.aaaaaaaa\n\n");
    await flujos[0].cerrar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(flujos[1].url).toBe("/bandeja/api/eventos?desde=ep000000.7.aaaaaaaa");
    expect(o.onEvento).not.toHaveBeenCalled();
  });

  describe("reiniciar", () => {
    it("olvida el cursor, reconecta sin él y recarga recién al quedar conectado", async () => {
      const o = await conectar();
      await flujos[0].emitir(listo("ep000000.5"));
      await flujos[0].emitir("event: reiniciar\ndata: {}\n\n" + bandeja("ep000000.6", "c1"));
      expect(flujos[0].signal.aborted).toBe(true);
      expect(o.onEvento).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3000);
      expect(flujos[1].url).toBe("/bandeja/api/eventos");
      expect(o.onRecargar).toHaveBeenCalledTimes(1);
      await flujos[1].emitir(listo("ep111111.0"));
      expect(o.onRecargar).toHaveBeenCalledTimes(2);
      expect(o.onEstado.mock.calls.flat()).toEqual(["conectando", "conectado"]);
    });

    it("reparte la vuelta al azar: le llega a todos a la vez", async () => {
      await conectar({ azar: () => 1 });
      await flujos[0].emitir(listo("ep000000.5") + "event: reiniciar\ndata: {}\n\n");
      await vi.advanceTimersByTimeAsync(2999);
      expect(flujos).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(flujos).toHaveLength(2);
    });
  });

  describe("cierre previsto y corte", () => {
    it("el cierre previsto no avisa ni recarga", async () => {
      const o = await conectar();
      await flujos[0].emitir(listo("ep000000.1"));
      await flujos[0].cerrar();
      await vi.advanceTimersByTimeAsync(1000);
      await flujos[1].emitir(listo("ep000000.1"));
      expect(o.onEstado.mock.calls.flat()).toEqual(["conectando", "conectado"]);
      expect(o.onRecargar).toHaveBeenCalledTimes(1);
    });

    it("si después del cierre previsto no se puede volver, se avisa", async () => {
      const o = await conectar();
      await flujos[0].emitir(listo("ep000000.1"));
      estadosHttp = [503];
      await flujos[0].cerrar();
      await vi.advanceTimersByTimeAsync(1000);
      expect(o.onEstado).toHaveBeenLastCalledWith("reconectando");
    });

    it("tampoco se calla si el pedido queda colgado", async () => {
      const o = await conectar();
      await flujos[0].emitir(listo("ep000000.1"));
      fetchFalso.mockImplementationOnce(() => new Promise(() => undefined));
      await flujos[0].cerrar();
      await vi.advanceTimersByTimeAsync(4999);
      expect(o.onEstado).toHaveBeenLastCalledWith("conectado");
      await vi.advanceTimersByTimeAsync(1);
      expect(o.onEstado).toHaveBeenLastCalledWith("reconectando");
    });

    it("un corte de verdad avisa y, al volver, recarga: pudo llevarse lecturas en curso", async () => {
      const o = await conectar();
      await flujos[0].emitir(listo("ep000000.1"));
      await flujos[0].cortar();
      expect(o.onEstado).toHaveBeenLastCalledWith("reconectando");
      await vi.advanceTimersByTimeAsync(1000);
      expect(flujos[1].url).toBe("/bandeja/api/eventos?desde=ep000000.1");
      await flujos[1].emitir(listo("ep000000.1"));
      expect(o.onRecargar).toHaveBeenCalledTimes(2);
      expect(o.onEstado).toHaveBeenLastCalledWith("conectado");
    });

    it("si la API ya pide recargar al volver, no se pide dos veces, y la espera vuelve a empezar", async () => {
      estadosHttp = [502, 502];
      const o = await conectar();
      await vi.advanceTimersByTimeAsync(3000);
      await flujos.at(-1)!.emitir("event: recargar\nid: ep000000.9\ndata: {}\n\n" + listo("ep000000.9"));
      expect(o.onRecargar).toHaveBeenCalledTimes(1);
      await flujos.at(-1)!.cerrar();
      await vi.advanceTimersByTimeAsync(1000);
      expect(fetchFalso).toHaveBeenCalledTimes(4);
    });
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
    const o = await conectar({ onEvento });
    await flujos[0].emitir("event: bandeja\ndata: {roto\n\nevent: bandeja\ndata: null\n\n" + bandeja(null, "c1") + bandeja(null, "c2"));
    expect(onEvento).toHaveBeenCalledTimes(2);
    // El evento que no se pudo aplicar ya movió el cursor: se recupera recargando.
    expect(o.onRecargar).toHaveBeenCalledTimes(2);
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

  it("la espera vuelve a empezar con el listo, no con lo reenviado antes de él", async () => {
    estadosHttp = [502, 502];
    await conectar();
    await vi.advanceTimersByTimeAsync(3000);
    await flujos.at(-1)!.emitir(bandeja("ep000000.2", "c1"));
    await flujos.at(-1)!.cerrar();
    await vi.advanceTimersByTimeAsync(3999);
    expect(fetchFalso).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    await flujos.at(-1)!.emitir(bandeja("ep000000.3", "c1") + listo("ep000000.3"));
    await flujos.at(-1)!.cerrar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchFalso).toHaveBeenCalledTimes(5);
  });

  it("desconectar justo después de llegar un trozo no deja el temporizador de silencio", async () => {
    await conectar();
    const llegando = flujos[0].emitir(": ping\n\n");
    parar!();
    await llegando;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("respeta Retry-After cuando pide más que la espera propia", async () => {
    estadosHttp = [{ retryAfter: "20" }];
    await conectar();
    await vi.advanceTimersByTimeAsync(19_999);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  describe("al volver la red o la pestaña", () => {
    let ventana: EventTarget;
    let documento: EventTarget & { visibilityState: string };
    beforeEach(() => {
      ventana = new EventTarget();
      documento = Object.assign(new EventTarget(), { visibilityState: "visible" });
      vi.stubGlobal("window", ventana);
      vi.stubGlobal("document", documento);
    });
    afterEach(() => {
      parar?.(); // antes de quitar los dobles, para que desenganche sus oyentes
      vi.unstubAllGlobals();
    });
    const volver = async (donde: EventTarget, tipo: string) => (donde.dispatchEvent(new Event(tipo)), void (await tic()));

    it.each([
      ["online", () => ventana],
      ["visibilitychange", () => documento],
    ])("%s reintenta ya, sin esperar el turno", async (tipo, donde) => {
      estadosHttp = [502];
      await conectar();
      await volver(donde(), tipo);
      expect(fetchFalso).toHaveBeenCalledTimes(2);
    });

    it("con la pestaña oculta no adelanta nada", async () => {
      estadosHttp = [502];
      await conectar();
      documento.visibilityState = "hidden";
      await volver(documento, "visibilitychange");
      expect(fetchFalso).toHaveBeenCalledTimes(1);
    });

    it("no se saltea un Retry-After", async () => {
      estadosHttp = [{ retryAfter: "20" }];
      await conectar();
      await volver(ventana, "online");
      expect(fetchFalso).toHaveBeenCalledTimes(1);
    });

    it("tras una suspensión con la conexión muerta reconecta ya; si está viva, la deja", async () => {
      await conectar();
      await volver(ventana, "online");
      expect(flujos).toHaveLength(1);
      vi.setSystemTime(Date.now() + 60_000); // suspendida: pasa la hora sin que corran los temporizadores
      await volver(documento, "visibilitychange");
      expect(flujos[0].signal.aborted).toBe(true);
      expect(flujos).toHaveLength(2);
    });

    it("desconectar quita los oyentes", async () => {
      estadosHttp = [502];
      await conectar();
      parar!();
      await volver(ventana, "online");
      expect(fetchFalso).toHaveBeenCalledTimes(1);
    });
  });
});
