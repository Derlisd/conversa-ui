// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "./errores";
import { claveDeItem, fusionarHilo, primerNoLeido, useConversacion } from "./hilo";
import type { CicloHilo, ItemHilo, MensajeHilo } from "./tipos";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const A = "a";
const B = "b";
const fecha = (min: number) => new Date(Date.UTC(2026, 11, 1, 10, min)).toISOString();
const msj = (id: string, min: number, extra: Partial<MensajeHilo> = {}): MensajeHilo => ({
  clase: "mensaje",
  id,
  conversacion_id: A,
  fecha: fecha(min),
  direccion: "ENTRANTE",
  tipo: "TEXTO",
  texto: id,
  transcripcion: null,
  adjunto: null,
  ubicacion: null,
  estado: "ENTREGADO",
  error_legible: null,
  plantilla: false,
  autor: { tipo: "cliente" },
  ...extra,
});
const ciclo = (conversacion_id: string): CicloHilo => ({ clase: "ciclo", conversacion_id, desde: fecha(0), texto: `Conversación ${conversacion_id}` });
const claves = (items: ItemHilo[]) => items.map(claveDeItem);

describe("fusionarHilo", () => {
  it("una página de nuevo a viejo queda de viejo a nuevo y el ciclo encabeza sus ítems", () => {
    const pagina = [msj("4", 4), msj("3", 3), ciclo(A), msj("2", 2, { conversacion_id: "vieja" }), msj("1", 1, { conversacion_id: "vieja" })];
    expect(claves(fusionarHilo([], pagina))).toEqual(["mensaje:1", "mensaje:2", "ciclo:a", "mensaje:3", "mensaje:4"]);
  });

  it("el ciclo que llega en la página siguiente a la de sus ítems también los encabeza", () => {
    const primera = fusionarHilo([], [msj("4", 4), msj("3", 3)]);
    expect(claves(fusionarHilo(primera, [ciclo(A), msj("2", 2, { conversacion_id: "vieja" })]))).toEqual(["mensaje:2", "ciclo:a", "mensaje:3", "mensaje:4"]);
  });

  it("no duplica y actualiza el estado de un mensaje", () => {
    const actual = fusionarHilo([], [msj("2", 2, { estado: "ENCOLADO" }), msj("1", 1)]);
    const r = fusionarHilo(actual, [msj("3", 3), msj("2", 2, { estado: "LEIDO" })]);
    expect(claves(r)).toEqual(["mensaje:1", "mensaje:2", "mensaje:3"]);
    expect(r[1]).toMatchObject({ estado: "LEIDO" });
  });
});

describe("primerNoLeido", () => {
  const items = [msj("1", 1), msj("2", 2, { direccion: "SALIENTE" }), msj("3", 3), msj("4", 4)];
  it("es el primer entrante posterior a la lectura", () => {
    expect(primerNoLeido(items, fecha(1))).toBe("mensaje:3");
    expect(primerNoLeido(items, fecha(4))).toBeNull();
    expect(primerNoLeido(items, null)).toBe("mensaje:1");
  });
});

type Hilo = { items: ItemHilo[]; siguiente: string | null; leido_hasta: string | null; ciclos_anteriores: boolean };
const hilo = (items: ItemHilo[], siguiente: string | null = null): Hilo => ({ items, siguiente, leido_hasta: null, ciclos_anteriores: false });
type Pedido = { ruta: string; cursor: string | null; signal: AbortSignal; ok(v: unknown): void; mal(e: unknown): void };

describe("useConversacion", () => {
  let pedidos: Pedido[] = [];
  beforeEach(() => {
    pedidos = [];
    mocks.pedir.mockReset().mockImplementation(
      (ruta: string, o: { consulta?: URLSearchParams; signal: AbortSignal }) =>
        new Promise((ok, mal) => pedidos.push({ ruta, cursor: o.consulta?.get("cursor") ?? null, signal: o.signal, ok, mal })),
    );
  });
  const detalle = (id: string) => ({ id, ultimo_entrante_id: null });
  const responder = (ruta: string, v: unknown, cursor: string | null = null) =>
    act(async () => {
      const i = pedidos.findIndex((p) => p.ruta === ruta && p.cursor === cursor);
      expect(i, `sin pedido de ${ruta}`).toBeGreaterThanOrEqual(0);
      const [p] = pedidos.splice(i, 1);
      if (v instanceof Error) p.mal(v);
      else p.ok(v);
    });
  const abrir = async (id: string, h: Hilo) => {
    await responder(`conversaciones/${id}`, detalle(id));
    await responder(`conversaciones/${id}/hilo`, h);
  };

  it("carga el detalle y el hilo", async () => {
    const { result } = renderHook(() => useConversacion(A));
    expect(result.current.fase).toBe("cargando");
    await abrir(A, hilo([msj("2", 2), msj("1", 1)], "c1"));
    expect(result.current).toMatchObject({ fase: "listo", siguiente: "c1", detalle: { id: A } });
    expect(claves(result.current.items)).toEqual(["mensaje:1", "mensaje:2"]);
  });

  it("la respuesta de la conversación anterior que llega tarde se ignora", async () => {
    const { result, rerender } = renderHook(({ id }) => useConversacion(id), { initialProps: { id: A } });
    const [detalleA, hiloA] = pedidos.splice(0, 2);
    rerender({ id: B });
    expect(detalleA.signal.aborted).toBe(true);
    await act(async () => {
      detalleA.ok(detalle(A));
      hiloA.ok(hilo([msj("de-a", 1)]));
    });
    expect(result.current).toMatchObject({ fase: "cargando", items: [], detalle: null });
    await abrir(B, hilo([msj("de-b", 1, { conversacion_id: B })]));
    expect(claves(result.current.items)).toEqual(["mensaje:de-b"]);
  });

  it("al cambiar de conversación no queda a la vista nada de la anterior", async () => {
    const { result, rerender } = renderHook(({ id }) => useConversacion(id), { initialProps: { id: A } });
    await abrir(A, hilo([msj("de-a", 1)]));
    rerender({ id: B });
    expect(result.current).toMatchObject({ items: [], detalle: null, fase: "cargando" });
  });

  it("cargarAnteriores suma la página vieja, y dos veces seguidas la pide una sola vez", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("3", 3)], "c1"));
    act(() => {
      result.current.cargarAnteriores();
      result.current.cargarAnteriores();
    });
    expect(pedidos).toHaveLength(1);
    expect(result.current.fase).toBe("cargandoMas");
    await responder(`conversaciones/${A}/hilo`, hilo([msj("2", 2)]), "c1");
    expect(claves(result.current.items)).toEqual(["mensaje:2", "mensaje:3"]);
    expect(result.current).toMatchObject({ siguiente: null, fase: "listo" });
  });

  it("con el cursor vencido recarga desde la primera página", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("3", 3)], "c1"));
    act(() => result.current.cargarAnteriores());
    await responder(`conversaciones/${A}/hilo`, new ErrorBandeja(400, "CURSOR_INVALIDO", ""), "c1");
    await abrir(A, hilo([msj("4", 4)], "c2"));
    expect(claves(result.current.items)).toEqual(["mensaje:4"]);
    expect(result.current).toMatchObject({ siguiente: "c2", error: undefined });
  });

  it("refrescar fusiona sin perder lo viejo ni su cursor", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("2", 2)], "c1"));
    act(() => result.current.refrescar());
    expect(result.current.fase).toBe("listo");
    await abrir(A, hilo([msj("3", 3), msj("2", 2, { estado: "LEIDO" })], "otro"));
    expect(claves(result.current.items)).toEqual(["mensaje:2", "mensaje:3"]);
    expect(result.current.siguiente).toBe("c1");
  });

  it("si entre lo cargado y lo nuevo falta una parte, empieza de nuevo: nunca deja un hueco", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("2", 2)], "c1"));
    act(() => result.current.refrescar());
    await abrir(A, hilo([msj("90", 50), msj("89", 49)], "c9"));
    expect(claves(result.current.items)).toEqual(["mensaje:89", "mensaje:90"]);
    expect(result.current.siguiente).toBe("c9");
  });

  it("releer vuelve a pedir la página con la que llegó el mensaje", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("3", 3)], "c1"));
    act(() => result.current.cargarAnteriores());
    await responder(`conversaciones/${A}/hilo`, hilo([msj("2", 2, { estado: "ENVIADO" })]), "c1");
    act(() => result.current.releer("2"));
    await responder(`conversaciones/${A}/hilo`, hilo([msj("2", 2, { estado: "LEIDO" })]), "c1");
    expect(result.current.items[0]).toMatchObject({ id: "2", estado: "LEIDO" });
  });

  it("dos mensajes de la misma página: la vuelta de más busca a los dos, aunque se hayan corrido", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("2", 2), msj("1", 1)], "c1"));
    act(() => {
      result.current.releer("2");
      result.current.releer("1");
    });
    await responder(`conversaciones/${A}/hilo`, hilo([msj("2", 2), msj("1", 1)], "c1"));
    // Entró otro y «1» pasó a la página siguiente.
    await responder(`conversaciones/${A}/hilo`, hilo([msj("3", 3), msj("2", 2)], "c2"));
    await responder(`conversaciones/${A}/hilo`, hilo([msj("1", 1, { estado: "LEIDO" })]), "c2");
    expect(result.current.items[0]).toMatchObject({ id: "1", estado: "LEIDO" });
  });

  it("una lectura que salió antes no pisa lo que trajo una posterior", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("1", 1, { estado: "ENCOLADO" })]));
    act(() => result.current.releer("1"));
    const vieja = pedidos.splice(0, 1)[0];
    act(() => result.current.refrescar());
    await abrir(A, hilo([msj("1", 1, { estado: "LEIDO" })]));
    await act(async () => vieja.ok(hilo([msj("1", 1, { estado: "ENVIADO" })])));
    expect(result.current.items[0]).toMatchObject({ estado: "LEIDO" });
  });

  it("un 404 la da por no disponible", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await responder(`conversaciones/${A}`, new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "La conversación no existe."));
    expect(result.current).toMatchObject({ noDisponible: true, detalle: null, items: [] });
  });

  it("ocultar la cierra ya, aunque llegue una lectura que estaba en camino; si vuelve a verse, refrescar la trae", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("1", 1)]));
    act(() => result.current.refrescar());
    act(() => result.current.ocultar());
    expect(result.current).toMatchObject({ noDisponible: true, detalle: null, items: [] });
    pedidos.splice(0).forEach((p) => p.ok(p.ruta.endsWith("/hilo") ? hilo([msj("1", 1)]) : detalle(A)));
    await act(async () => undefined);
    expect(result.current.noDisponible).toBe(true);
    act(() => result.current.refrescar());
    await abrir(A, hilo([msj("2", 2)]));
    expect(result.current.noDisponible).toBe(false);
    expect(claves(result.current.items)).toEqual(["mensaje:2"]);
  });

  it("si falla la carga hay error, y refrescar vuelve a empezar", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await responder(`conversaciones/${A}`, new ErrorBandeja(500, null, "x"));
    expect(result.current).toMatchObject({ fase: "error", error: "Algo salió mal. Probá de nuevo." });
    act(() => result.current.refrescar());
    expect(result.current.fase).toBe("cargando");
  });

  it("con la sesión vencida lo ya cargado sigue a la vista", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("1", 1)]));
    act(() => result.current.refrescar());
    await responder(`conversaciones/${A}`, new ErrorBandeja(401, null, ""));
    expect(result.current).toMatchObject({ sesionVencida: true, fase: "listo" });
    expect(result.current.items).toHaveLength(1);
  });

  it("los avisos seguidos se juntan: uno en curso y, después, uno solo más", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("1", 1)]));
    act(() => {
      for (let i = 0; i < 5; i++) result.current.refrescar();
    });
    expect(pedidos).toHaveLength(2);
    await abrir(A, hilo([msj("1", 1)]));
    await waitFor(() => expect(pedidos).toHaveLength(2));
    await abrir(A, hilo([msj("1", 1)]));
    expect(pedidos).toHaveLength(0);
  });

  it("agregar muestra ya lo que se acaba de mandar", async () => {
    const { result } = renderHook(() => useConversacion(A));
    await abrir(A, hilo([msj("1", 1)]));
    act(() => result.current.agregar(msj("2", 2)));
    expect(claves(result.current.items)).toEqual(["mensaje:1", "mensaje:2"]);
  });
});
