// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "./errores";
import { LISTA_VACIA, reducirLista, tiempoRelativo, tonoDePrioridad, useContadores, useListaBandeja, type EstadoLista } from "./lista";
import type { FilaBandeja } from "./tipos";
import { leerUrl } from "./url";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const fila = (id: string, extra: Partial<FilaBandeja> = {}) => ({ id, no_leidos: 0, ...extra }) as FilaBandeja;
const pagina = (ids: string[], siguiente: string | null = null, parcial = false) => ({ items: ids.map((id) => fila(id)), siguiente, parcial });
const ids = (e: EstadoLista) => e.items.map((f) => f.id);
const con = (items: string[], extra: Partial<EstadoLista> = {}): EstadoLista => ({ ...LISTA_VACIA, fase: "listo", items: items.map((id) => fila(id)), ...extra });
const url = (q = "") => leerUrl(new URLSearchParams(q));

/** Un pedido que se contesta cuando el test quiere. */
function diferido() {
  let resolver!: (v: unknown) => void;
  let rechazar!: (e: unknown) => void;
  const promesa = new Promise((si, no) => {
    resolver = si;
    rechazar = no;
  });
  return { promesa, resolver, rechazar };
}
const consultaDe = (i: number) => mocks.pedir.mock.calls[i][1].consulta as URLSearchParams;

beforeEach(() => {
  mocks.pedir.mockReset();
});

describe("reducirLista", () => {
  it("pagina agrega sin repetir ids y el repetido queda con el dato nuevo, en su lugar", () => {
    const e = reducirLista(con(["a", "b"]), { tipo: "pagina", pagina: { items: [fila("b", { no_leidos: 3 }), fila("c"), fila("c")], siguiente: "x", parcial: false } });
    expect(ids(e)).toEqual(["a", "b", "c"]);
    expect(e.items[1].no_leidos).toBe(3);
    expect([e.fase, e.siguiente]).toEqual(["listo", "x"]);
  });

  it("pagina con reemplazar cambia la lista entera y conserva la selección", () => {
    const e = reducirLista(con(["a", "b"], { seleccion: new Set(["b"]) }), { tipo: "pagina", pagina: pagina(["c", "b"]), reemplazar: true });
    expect(ids(e)).toEqual(["c", "b"]);
    expect([...e.seleccion]).toEqual(["b"]);
  });

  it("un fallo de «cargar más» deja lo ya cargado; el de la primera página es un error", () => {
    const mas = reducirLista(con(["a"], { fase: "cargandoMas", siguiente: "x" }), { tipo: "fallo", error: new ErrorBandeja(500, null, "") });
    expect([ids(mas), mas.fase, mas.siguiente, mas.error]).toEqual([["a"], "listo", "x", "Algo salió mal. Probá de nuevo."]);
    const primera = reducirLista(LISTA_VACIA, { tipo: "fallo", error: new ErrorBandeja(0, null, "") });
    expect([primera.fase, primera.error]).toEqual(["error", "Sin conexión. Probá de nuevo."]);
  });

  it("la sesión vencida y el código quedan marcados", () => {
    const e = reducirLista(LISTA_VACIA, { tipo: "fallo", error: new ErrorBandeja(401, null, "") });
    expect(e.sesionVencida).toBe(true);
    expect(reducirLista(LISTA_VACIA, { tipo: "fallo", error: new ErrorBandeja(400, "FILTROS_INVALIDOS", "x") }).codigo).toBe("FILTROS_INVALIDOS");
  });

  it("fila actualiza en su lugar sin agregar; quitar saca también la selección; seleccionar alterna", () => {
    let e = reducirLista(con(["a", "b"]), { tipo: "seleccionar", id: "a" });
    expect([...e.seleccion]).toEqual(["a"]);
    e = reducirLista(e, { tipo: "fila", fila: fila("a", { no_leidos: 2 }) });
    expect([ids(e), e.items[0].no_leidos, [...e.seleccion]]).toEqual([["a", "b"], 2, ["a"]]);
    expect(ids(reducirLista(e, { tipo: "fila", fila: fila("z") }))).toEqual(["a", "b"]);
    const sin = reducirLista(e, { tipo: "quitar", id: "a" });
    expect([ids(sin), sin.seleccion.size]).toEqual([["b"], 0]);
    expect(reducirLista(e, { tipo: "seleccionar", id: "a" }).seleccion.size).toBe(0);
    expect(reducirLista(e, { tipo: "limpiarSeleccion" }).seleccion.size).toBe(0);
  });
});

describe("tiempoRelativo y tono", () => {
  const ahora = Date.parse("2026-12-24T15:00:00Z");
  it.each([
    ["2026-12-24T14:59:40Z", "ahora"],
    ["2026-12-24T14:55:00Z", "5 min"],
    ["2026-12-24T12:00:00Z", "3 h"],
    ["2026-12-22T12:00:00Z", "2 d"],
    ["2026-12-02T12:00:00Z", "02 dic"],
    ["2025-12-02T12:00:00Z", "02 dic 2025"],
  ])("%s es «%s»", (iso, texto) => expect(tiempoRelativo(iso, ahora)).toBe(texto));

  it.each([
    ["SLA_VENCIDO", "bad"],
    ["VENTANA_POR_VENCER", "warn"],
    ["MONTO", "info"],
    ["INTENCION", "info"],
    ["ESPERANDO", "neutro"],
    [null, "neutro"],
  ] as const)("%s va en %s", (motivo, tono) => expect(tonoDePrioridad(motivo)).toBe(tono));
});

describe("useListaBandeja", () => {
  const montar = (q = "") => renderHook(({ q }) => useListaBandeja(url(q)), { initialProps: { q } });

  it("pide la primera página de la pestaña y sigue con el cursor", async () => {
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "cur1")).mockResolvedValueOnce(pagina(["a", "b"]));
    const { result } = montar();
    expect(result.current.estado.fase).toBe("cargando");
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    expect(mocks.pedir.mock.calls[0][0]).toBe("conversaciones");
    expect(consultaDe(0).has("cursor")).toBe(false);
    await act(async () => result.current.cargarMas());
    expect(consultaDe(1).get("cursor")).toBe("cur1");
    expect(ids(result.current.estado)).toEqual(["a", "b"]);
  });

  it("dos «cargar más» seguidos hacen un solo pedido", async () => {
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "cur1")).mockReturnValue(diferido().promesa);
    const { result } = montar();
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    act(() => {
      result.current.cargarMas();
      result.current.cargarMas();
    });
    expect(mocks.pedir).toHaveBeenCalledTimes(2);
  });

  it.each(["p=todas", "sin_responder=true", "orden=recientes", "q=hola"])("cambiar a «%s» descarta el cursor", async (q) => {
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "cur1")).mockResolvedValueOnce(pagina(["b"]));
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    rerender({ q });
    await waitFor(() => expect(ids(result.current.estado)).toEqual(["b"]));
    expect(consultaDe(1).has("cursor")).toBe(false);
  });

  it("abrir una conversación no vuelve a pedir la lista", async () => {
    mocks.pedir.mockResolvedValue(pagina(["a"]));
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    rerender({ q: "c=b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1" });
    expect(mocks.pedir).toHaveBeenCalledTimes(1);
    expect(ids(result.current.estado)).toEqual(["a"]);
  });

  it("cambiar de filtros aborta el pedido anterior y su respuesta tardía no entra", async () => {
    const vieja = diferido();
    const nueva = diferido();
    mocks.pedir.mockReturnValueOnce(vieja.promesa).mockReturnValueOnce(nueva.promesa);
    const { result, rerender } = montar();
    rerender({ q: "p=todas" });
    expect(mocks.pedir.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => nueva.resolver(pagina(["nueva"])));
    await act(async () => vieja.resolver(pagina(["vieja"])));
    expect(ids(result.current.estado)).toEqual(["nueva"]);
  });

  it("al cambiar de pestaña no muestra ni un instante las filas de la anterior", async () => {
    mocks.pedir.mockResolvedValueOnce(pagina(["a"])).mockReturnValue(diferido().promesa);
    const vistas: string[] = [];
    const { rerender } = renderHook(
      ({ q }) => {
        const l = useListaBandeja(url(q));
        vistas.push(`${q}:${ids(l.estado).join()}`);
      },
      { initialProps: { q: "" } },
    );
    await waitFor(() => expect(vistas.at(-1)).toBe(":a"));
    rerender({ q: "p=todas" });
    expect(vistas.filter((v) => v.startsWith("p=todas"))).not.toContain("p=todas:a");
  });

  it("CURSOR_INVALIDO recarga desde la primera página", async () => {
    mocks.pedir
      .mockResolvedValueOnce(pagina(["a"], "cur1"))
      .mockRejectedValueOnce(new ErrorBandeja(400, "CURSOR_INVALIDO", ""))
      .mockResolvedValueOnce(pagina(["z"]));
    const { result } = montar();
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    await act(async () => result.current.cargarMas());
    await waitFor(() => expect(ids(result.current.estado)).toEqual(["z"]));
    expect(consultaDe(2).has("cursor")).toBe(false);
  });

  it("recargar trae tantas páginas como había, sin vaciar la lista ni perder la selección", async () => {
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "cur1")).mockResolvedValueOnce(pagina(["b"], "cur2"));
    const { result } = montar();
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    await act(async () => result.current.cargarMas());
    act(() => result.current.despachar({ tipo: "seleccionar", id: "b" }));
    const primera = diferido();
    mocks.pedir.mockReturnValueOnce(primera.promesa).mockResolvedValueOnce(pagina(["b"], "cur2"));
    act(() => result.current.recargar());
    expect(ids(result.current.estado)).toEqual(["a", "b"]);
    await act(async () => primera.resolver(pagina(["n"], "cur1")));
    await waitFor(() => expect(ids(result.current.estado)).toEqual(["n", "b"]));
    expect([...result.current.estado.seleccion]).toEqual(["b"]);
    expect(mocks.pedir).toHaveBeenCalledTimes(4);
  });
});

describe("recargar", () => {
  it("con la lista vacía tampoco vuelve al esqueleto", async () => {
    mocks.pedir.mockResolvedValueOnce(pagina([])).mockReturnValue(diferido().promesa);
    const { result } = renderHook(() => useListaBandeja(url()));
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    act(() => result.current.recargar());
    expect(result.current.estado.fase).toBe("listo");
  });
});

describe("useContadores", () => {
  it("los pide, los recarga y conserva los últimos si falla", async () => {
    mocks.pedir.mockResolvedValueOnce({ mias: 2 });
    const { result } = renderHook(() => useContadores());
    expect(result.current.contadores).toBeNull();
    await waitFor(() => expect(result.current.contadores).toEqual({ mias: 2 }));
    mocks.pedir.mockRejectedValueOnce(new ErrorBandeja(0, null, ""));
    await act(async () => result.current.recargar());
    expect(result.current.contadores).toEqual({ mias: 2 });
    expect(mocks.pedir.mock.calls[0][0]).toBe("contadores");
  });
});

describe("selección", () => {
  const marcada = (...items: string[]) => items.reduce((e, id) => reducirLista(e, { tipo: "seleccionar", id }), con(["a", "b", "c"]));

  it("recuerda la fila tal como se veía al marcarla", () => {
    const e = reducirLista(marcada("b"), { tipo: "fila", fila: fila("b", { no_leidos: 4 }) });
    expect(e.vistos.get("b")?.no_leidos).toBe(0);
    expect(reducirLista(e, { tipo: "seleccionar", id: "b" }).vistos.size).toBe(0);
  });

  it("una recarga no mueve ni hace desaparecer lo marcado", () => {
    const e = reducirLista(marcada("b", "c"), { tipo: "pagina", pagina: pagina(["c", "z", "a"]), reemplazar: true });
    expect(ids(e)).toEqual(["z", "b", "c", "a"]);
  });

  it("renovar toma lo que se ve en la próxima recarga, solo de las pedidas", () => {
    let e = reducirLista(marcada("a", "b"), { tipo: "renovar", ids: ["a"] });
    e = reducirLista(e, { tipo: "pagina", pagina: { items: [fila("a", { no_leidos: 2 }), fila("b", { no_leidos: 2 })], siguiente: null, parcial: false }, reemplazar: true });
    expect([e.vistos.get("a")?.no_leidos, e.vistos.get("b")?.no_leidos]).toEqual([2, 0]);
  });

  it("marcar varias respeta el tope de 100 y desmarcar saca las que se pidan", () => {
    const muchas = Array.from({ length: 105 }, (_, i) => `n${i}`);
    const e = reducirLista(con(muchas), { tipo: "marcar", ids: muchas });
    expect(e.seleccion.size).toBe(100);
    expect(reducirLista(e, { tipo: "seleccionar", id: "n104" }).seleccion.size).toBe(100);
    expect(reducirLista(e, { tipo: "desmarcar", ids: ["n0", "n1"] }).seleccion.size).toBe(98);
  });

  it("reiniciar la misma consulta la conserva; otra consulta la suelta", () => {
    const e = { ...marcada("a"), clave: "p=mias" };
    expect(reducirLista(e, { tipo: "reiniciar", clave: "p=mias" }).seleccion.size).toBe(1);
    expect(reducirLista(e, { tipo: "reiniciar", clave: "p=todas" }).seleccion.size).toBe(0);
  });
});

describe("recarga con la lista quieta", () => {
  const recarga = (e: EstadoLista, idsNuevos: string[], quieta = true) => reducirLista(e, { tipo: "pagina", pagina: pagina(idsNuevos), reemplazar: true, quieta });

  it("actualiza las filas en su lugar y deja en espera el orden nuevo", () => {
    const e = reducirLista(con(["a", "b", "c"]), { tipo: "pagina", pagina: { ...pagina(["n", "c", "a"]), items: [fila("n"), fila("c", { no_leidos: 2 }), fila("a")] }, reemplazar: true, quieta: true });
    expect(ids(e)).toEqual(["a", "b", "c"]);
    expect(e.items[2].no_leidos).toBe(2);
    expect(e.enEspera?.map((f) => f.id)).toEqual(["n", "c", "a"]);
    const listo = reducirLista(e, { tipo: "acomodar" });
    expect(ids(listo)).toEqual(["n", "c", "a"]);
    expect(listo.enEspera).toBeUndefined();
  });

  it("con el mismo orden no queda nada en espera; una lista vacía se llena igual", () => {
    expect(recarga(con(["a", "b"]), ["a", "b"]).enEspera).toBeUndefined();
    expect(ids(recarga(con([]), ["a"]))).toEqual(["a"]);
  });

  it("lo oculto se va también de lo que espera, y «cargar más» suma en los dos", () => {
    let e = recarga(con(["a", "b"]), ["n", "a", "b"]);
    e = reducirLista(e, { tipo: "quitar", id: "n" });
    expect(e.enEspera).toBeUndefined();
    e = recarga(con(["a", "b"]), ["n", "a", "b"]);
    e = reducirLista(e, { tipo: "pagina", pagina: pagina(["z"]) });
    expect(ids(e)).toEqual(["a", "b", "z"]);
    expect(e.enEspera?.map((f) => f.id)).toEqual(["n", "a", "b", "z"]);
  });

  it("la fila que no cambió es el mismo objeto: no se vuelve a dibujar", () => {
    const antes = con(["a", "b"]);
    const e = reducirLista(antes, { tipo: "pagina", pagina: { ...pagina([]), items: [fila("b", { no_leidos: 1 }), fila("a")] }, reemplazar: true });
    expect(e.items[1]).toBe(antes.items[0]);
    expect(e.items[0]).not.toBe(antes.items[1]);
  });
});

describe("ponerAlDia", () => {
  it("espera a «cargar más» en vez de cortarlo, y trae tanto como quedó", async () => {
    const mas = diferido();
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "c1")).mockReturnValueOnce(mas.promesa).mockResolvedValueOnce(pagina(["b"], "c1")).mockResolvedValueOnce(pagina(["a"]));
    const { result } = renderHook(() => useListaBandeja(url()));
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    act(() => result.current.cargarMas());
    let fin = false;
    act(() => void result.current.ponerAlDia().then(() => (fin = true)));
    expect(mocks.pedir).toHaveBeenCalledTimes(2);
    await act(async () => mas.resolver(pagina(["b"])));
    await waitFor(() => expect(fin).toBe(true));
    expect(ids(result.current.estado)).toEqual(["b", "a"]);
  });

  it("«cargar más» durante una recarga silenciosa no se pierde", async () => {
    const recarga = diferido();
    mocks.pedir.mockResolvedValueOnce(pagina(["a"], "c1")).mockReturnValueOnce(recarga.promesa).mockResolvedValueOnce(pagina(["b"]));
    const { result } = renderHook(() => useListaBandeja(url()));
    await waitFor(() => expect(result.current.estado.fase).toBe("listo"));
    act(() => void result.current.ponerAlDia());
    await act(async () => {
      result.current.cargarMas();
      result.current.cargarMas();
    });
    expect(mocks.pedir).toHaveBeenCalledTimes(2);
    await act(async () => recarga.resolver(pagina(["a"], "c2")));
    await waitFor(() => expect(ids(result.current.estado)).toEqual(["a", "b"]));
    expect(consultaDe(2).get("cursor")).toBe("c2");
    expect(mocks.pedir).toHaveBeenCalledTimes(3);
  });

  it("si la primera carga había fallado, la arregla sin pasar por el esqueleto", async () => {
    mocks.pedir.mockRejectedValueOnce(new ErrorBandeja(0, null, "")).mockResolvedValueOnce(pagina(["a"]));
    const { result } = renderHook(() => useListaBandeja(url()));
    await waitFor(() => expect(result.current.estado.fase).toBe("error"));
    await act(() => result.current.ponerAlDia());
    expect([result.current.estado.fase, ids(result.current.estado)]).toEqual(["listo", ["a"]]);
  });
});
