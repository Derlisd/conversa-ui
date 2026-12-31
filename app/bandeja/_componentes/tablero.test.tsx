// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { EventoCliente } from "@/lib/bandeja/eventos";
import type { ColumnaTablero, Etapa, Tarjeta } from "@/lib/bandeja/tipos";
import { AplicacionBandeja, type Contexto } from "./aplicacion";
import { C1, C2, C3, fila } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn(), refresh: vi.fn(), hacer: vi.fn(), eventos: {} as { onEvento?: (e: unknown) => void } }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("@/lib/bandeja/useEventosBandeja", () => ({
  useEventosBandeja: (o: { onEvento(e: unknown): void }) => {
    mocks.eventos.onEvento = o.onEvento;
    return { estado: "conectado", reconectar: () => undefined };
  },
}));
vi.mock("./conversacion", async () => {
  const { useEffect, useImperativeHandle } = await import("react");
  type Falsa = { id: string; ref?: React.Ref<unknown>; onDetalle?(d: unknown): void };
  return {
    Conversacion: ({ id, ref, onDetalle }: Falsa) => {
      useImperativeHandle(ref, () => ({ hacer: () => mocks.hacer(id) }));
      useEffect(() => onDetalle?.({ id, permisos: {}, contacto: { id: "k" }, etiquetas: [] }), [id, onDetalle]);
      return <p>hilo de {id}</p>;
    },
  };
});
vi.mock("./panel-cliente", () => ({ PanelCliente: () => null }));
vi.mock("next/navigation", async () => {
  const falsa = await (await import("./pruebas-comunes")).navegacionFalsa();
  return { ...falsa, useRouter: () => ({ refresh: mocks.refresh }) };
});

const E1 = "11111111-1111-4111-8111-111111111111";
const E2 = "22222222-2222-4222-8222-222222222222";
const E3 = "33333333-3333-4333-8333-333333333333";
const etapa = (id: string, nombre: string, extra: Partial<Etapa> = {}): Etapa => ({ id, nombre, color: "#2563eb", orden: 0, tipo: "ABIERTA", clave: null, ...extra });
const tarjeta = (id: string, nombre: string, extra: Partial<Tarjeta> = {}): Tarjeta => ({ ...fila(id, nombre), etapa: null, monto: null, proxima_accion: null, ...extra });
const columna = (e: Etapa, items: Tarjeta[], extra: Partial<ColumnaTablero> = {}): ColumnaTablero => ({ etapa: e, total: items.length, montos: [], items, siguiente: null, ...extra });

const NUEVO = etapa(E1, "Nuevo");
const ARMANDO = etapa(E2, "Armando pedido");
const PERDIDO = etapa(E3, "Perdido", { tipo: "PERDIDA" });
const ana = () => tarjeta(C1, "Ana", { monto: { moneda: "PYG", monto: 250000 }, proxima_accion: "Mandarle el link de pago", prioridad: { puntaje: 1, motivo: "ESPERANDO", texto: "Esperando hace 40 min" }, no_leidos: 2 });
/** Lo que tiene la API: las pruebas lo cambian como lo cambiaría ella. */
let columnas: () => ColumnaTablero[];
let escribir: (ruta: string, cuerpo: Record<string, unknown>) => unknown;
let paginas: (ruta: string, consulta: URLSearchParams) => unknown;
let fallaDeLectura: Error | null;

const inicial = () => [columna(NUEVO, [ana(), tarjeta(C2, "Bruno")], { montos: [{ moneda: "PYG", monto: "250000" }] }), columna(ARMANDO, [tarjeta(C3, "Carla")]), columna(PERDIDO, [])];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/bandeja?modo=tablero");
  columnas = inicial;
  fallaDeLectura = null;
  escribir = (_, cuerpo) => ({ etapa: { id: cuerpo.etapa_id, en: new Date().toISOString(), origen: "PERSONA", motivo: cuerpo.motivo ?? null }, anterior_id: cuerpo.desde_etapa_id });
  paginas = () => ({ items: [], siguiente: null });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { metodo?: string; consulta?: URLSearchParams; cuerpo?: Record<string, unknown> } = {}) => {
    if (o.metodo && o.metodo !== "GET") return escribir(ruta, o.cuerpo!);
    if (ruta === "tablero") {
      if (fallaDeLectura) throw fallaDeLectura;
      return { columnas: columnas() };
    }
    if (ruta.startsWith("tablero/")) return paginas(ruta, o.consulta!);
    if (ruta === "vistas") return [];
    if (ruta === "presencia") return { estado: "DISPONIBLE" };
    if (ruta === "contadores") return { mias: 0, sin_asignar: 0, equipo: 0, todas: 0, bot: 0, pospuestas: 0, no_leidas_mias: 0 };
    if (ruta === "conversaciones") return { items: [], siguiente: null, parcial: false };
    throw new ErrorBandeja(404, null, "");
  });
});
afterEach(() => vi.useRealTimers());

const ADMIN: Contexto = { yo: "yo", rol: "ADMIN", soloLectura: false };
const montar = async (contexto: Partial<Contexto> = {}) => {
  const r = render(<AplicacionBandeja persona="empresa:yo" contexto={{ ...ADMIN, ...contexto }} />);
  await screen.findByText("Ana");
  return r;
};
const col = (nombre: string) => screen.getByRole("region", { name: new RegExp(`^${nombre},`) });
const nombresEn = (etapaNombre: string) => [...col(etapaNombre).querySelectorAll("[data-fila]")].map((b) => b.getAttribute("data-fila"));
const li = (id: string) => document.querySelector<HTMLElement>(`[data-tarjeta="${id}"]`)!;
const llamadas = (ruta: string) => mocks.pedir.mock.calls.filter(([r]) => r === ruta);
const puts = () => mocks.pedir.mock.calls.filter(([, o]) => o?.metodo === "PUT").map(([ruta, o]) => [ruta, o.cuerpo]);
const moverA = async (nombre: string, destino: string) => {
  await userEvent.click(screen.getByRole("button", { name: `Mover la conversación de ${nombre}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: destino }));
};
const transferencia = () => ({ setData: vi.fn(), getData: () => "", effectAllowed: "", dropEffect: "" });
const evento = (e: EventoCliente) => act(async () => mocks.eventos.onEvento!(e));
const soltarEn = (id: string, destino: string) => {
  const dataTransfer = transferencia();
  fireEvent.dragStart(li(id), { dataTransfer });
  fireEvent.dragOver(col(destino), { dataTransfer });
  fireEvent.drop(col(destino), { dataTransfer });
  fireEvent.dragEnd(li(id) ?? document.body, { dataTransfer });
};

describe("lista o tablero", () => {
  it("la lista es la de siempre; el tablero se elige en la cabecera, va en la URL y se recuerda", async () => {
    window.history.replaceState(null, "", "/bandeja");
    const { unmount } = render(<AplicacionBandeja persona="empresa:yo" contexto={ADMIN} />);
    await waitFor(() => expect(llamadas("conversaciones")).toHaveLength(1));
    expect(llamadas("tablero")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Tablero" }));
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(window.location.search).toBe("?modo=tablero");
    unmount();

    window.history.replaceState(null, "", "/bandeja");
    await montar();
    await waitFor(() => expect(window.location.search).toBe("?modo=tablero"));
    await userEvent.click(screen.getByRole("button", { name: "Lista" }));
    expect(window.location.search).toBe("");
    expect(screen.getByRole("navigation", { name: "Pestañas" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /^Nuevo,/ })).not.toBeInTheDocument();
  });

  it("columnas con cantidad y suma, y la tarjeta con lo que hay que saber; un solo pedido", async () => {
    await montar();
    expect(col("Nuevo")).toHaveAccessibleName("Nuevo, 2 conversaciones");
    expect(within(col("Nuevo")).getAllByText(/250\.000/)).toHaveLength(2);
    const t = within(li(C1));
    expect(t.getByText("Esperando hace 40 min")).toBeInTheDocument();
    expect(t.getByText("Mandarle el link de pago")).toBeInTheDocument();
    expect(t.getByLabelText("2 sin leer")).toBeInTheDocument();
    expect(within(col("Perdido")).getByText("Nada acá por ahora")).toBeInTheDocument();
    expect(mocks.pedir.mock.calls.filter(([r]) => String(r).startsWith("conversaciones"))).toHaveLength(0);
    expect(llamadas("tablero")).toHaveLength(1);
  });

  it("usa los filtros y la búsqueda de la bandeja, sin el estado", async () => {
    window.history.replaceState(null, "", "/bandeja?modo=tablero&estado=CERRADA&sin_responder=true");
    await montar();
    expect(String(llamadas("tablero")[0][1].consulta)).toBe("sin_responder=true");
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar en las conversaciones" }), "ana");
    await waitFor(() => expect(String(llamadas("tablero").at(-1)![1].consulta)).toBe("sin_responder=true&q=ana"));
    await userEvent.click(screen.getByRole("button", { name: "Solo las mías" }));
    await waitFor(() => expect(String(llamadas("tablero").at(-1)![1].consulta)).toContain("asignado=yo"));
  });

  it("con una vista guardada manda sus filtros, sin pestaña, orden ni la vista", async () => {
    const V = "55555555-5555-4555-8555-555555555555";
    const normal = mocks.pedir.getMockImplementation()!;
    mocks.pedir.mockImplementation(async (ruta: string, o) =>
      ruta === "vistas" ? [{ id: V, nombre: "Urgentes", filtros: { pestania: "todas", sin_responder: true }, orden_lista: "antiguas", de_empresa: true, equipo_id: null }] : normal(ruta, o),
    );
    window.history.replaceState(null, "", `/bandeja?modo=tablero&p=todas&orden=recientes&vista=${V}`);
    await montar();
    expect(llamadas("tablero").map(([, o]) => String(o.consulta))).toEqual(["sin_responder=true"]);
  });

  it("si no carga lo dice y se puede reintentar", async () => {
    fallaDeLectura = new ErrorBandeja(400, "X", "Ese filtro no vale.");
    render(<AplicacionBandeja persona="empresa:yo" contexto={ADMIN} />);
    expect(await screen.findByText("No pudimos cargar el tablero")).toBeInTheDocument();
    fallaDeLectura = null;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Ana")).toBeInTheDocument();
  });

  it("al llegar al final de una columna trae la página que sigue, de esa columna", async () => {
    columnas = () => [columna(NUEVO, [ana()], { total: 2, siguiente: "cur" }), columna(ARMANDO, [])];
    paginas = () => ({ items: [tarjeta(C2, "Bruno")], siguiente: null });
    await montar();
    fireEvent.scroll(col("Nuevo").querySelector(".overflow-y-auto")!);
    expect(await screen.findByText("Bruno")).toBeInTheDocument();
    const [ruta, o] = mocks.pedir.mock.calls.find(([r]) => r === `tablero/${E1}`)!;
    expect([ruta, o.consulta.get("cursor")]).toEqual([`tablero/${E1}`, "cur"]);
    expect(screen.queryByRole("button", { name: "Ver más" })).not.toBeInTheDocument();
  });
});

describe("mover de etapa", () => {
  it("con el menú: se ve en el acto, se guarda con la etapa de la que sale y se puede deshacer", async () => {
    let contestar!: () => void;
    const normal = escribir;
    escribir = (ruta, cuerpo) => new Promise((listo) => (contestar = () => listo(normal(ruta, cuerpo))));
    await montar();
    await moverA("Ana", "Armando pedido");
    expect(nombresEn("Armando pedido")).toEqual([C1, C3]);
    expect(col("Nuevo")).toHaveAccessibleName("Nuevo, 1 conversación");
    expect(puts()).toEqual([[`conversaciones/${C1}/etapa`, { etapa_id: E2, desde_etapa_id: E1 }]]);
    columnas = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(ARMANDO, [ana(), tarjeta(C3, "Carla")]), columna(PERDIDO, [])];
    await act(async () => contestar());
    escribir = normal;
    columnas = inicial;
    await userEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    expect(puts().at(-1)).toEqual([`conversaciones/${C1}/etapa`, { etapa_id: E1, desde_etapa_id: E2 }]);
    expect(nombresEn("Nuevo")[0]).toBe(C1);
  });

  it("«Deshacer» dura 8 segundos", async () => {
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    soltarEn(C1, "Armando pedido");
    expect(await screen.findByRole("button", { name: "Deshacer" })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(8_100));
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  it("no pisa al deshacer si alguien la movió en el medio", async () => {
    await montar();
    await moverA("Ana", "Armando pedido");
    await screen.findByRole("button", { name: "Deshacer" });
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E3, origen: "PERSONA" } });
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(puts()).toHaveLength(1);
    expect(screen.getByText("Alguien la movió después: la dejamos donde está.")).toBeInTheDocument();
  });

  it.each([
    [new ErrorBandeja(409, "ETAPA_CAMBIO", "cambió"), "Alguien la movió antes. Te mostramos dónde quedó."],
    [new ErrorBandeja(403, "SIN_PERMISO", "No podés escribir en esta conversación."), "No podés escribir en esta conversación."],
  ])("si la API dice que no, vuelve a su lugar y lo cuenta", async (error, texto) => {
    escribir = () => Promise.reject(error);
    await montar();
    soltarEn(C1, "Armando pedido");
    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    expect(nombresEn("Nuevo")).toContain(C1);
    expect(nombresEn("Armando pedido")).toEqual([C3]);
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  it("a la etapa perdida pide un motivo, que es opcional; cancelar no mueve", async () => {
    await montar();
    await moverA("Ana", "Perdido");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(puts()).toEqual([]);
    expect(nombresEn("Nuevo")).toContain(C1);
    soltarEn(C1, "Perdido");
    await userEvent.type(screen.getByRole("textbox", { name: "Motivo (opcional)" }), "Precio");
    await userEvent.click(screen.getByRole("button", { name: "Pasar a Perdido" }));
    expect(puts()).toEqual([[`conversaciones/${C1}/etapa`, { etapa_id: E3, desde_etapa_id: E1, motivo: "Precio" }]]);
  });

  it("con el teclado: Mayús y flechas la pasan a la columna de al lado, se anuncia y el foco la sigue", async () => {
    await montar();
    const boton = () => document.querySelector<HTMLElement>(`[data-fila="${C1}"]`)!;
    boton().focus();
    fireEvent.keyDown(boton(), { key: "ArrowDown" });
    expect(document.activeElement).toHaveAttribute("data-fila", C2);
    boton().focus();
    columnas = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(ARMANDO, [ana(), tarjeta(C3, "Carla")]), columna(PERDIDO, [])];
    fireEvent.keyDown(boton(), { key: "ArrowRight", shiftKey: true });
    expect(nombresEn("Armando pedido")).toContain(C1);
    expect(document.activeElement).toBe(boton());
    expect(screen.getByText("Moviste la conversación de Ana a Armando pedido.")).toBeInTheDocument();
    fireEvent.keyDown(boton(), { key: "m" });
    expect(await screen.findByRole("menuitem", { name: "Nuevo" })).toBeInTheDocument();
  });

  it("Enter abre la conversación, y el importe del carrito no se repite en la etiqueta", async () => {
    columnas = () => [columna(NUEVO, [tarjeta(C1, "Ana", { monto: { moneda: "PYG", monto: 250000 }, prioridad: { puntaje: 1, motivo: "MONTO", texto: "Carrito Gs. 250.000" } })]), columna(PERDIDO, [])];
    await montar();
    expect(within(li(C1)).queryByText("Carrito Gs. 250.000")).not.toBeInTheDocument();
    const boton = document.querySelector<HTMLElement>(`[data-fila="${C1}"]`)!;
    fireEvent.keyDown(boton, { key: "Enter" });
    await waitFor(() => expect(boton).toHaveAttribute("aria-current", "true"));
  });

  it("en solo lectura no se mueve nada", async () => {
    await montar({ soloLectura: true });
    expect(screen.queryByRole("button", { name: /^Mover la conversación/ })).not.toBeInTheDocument();
    expect(li(C1)).not.toHaveAttribute("draggable");
  });
});

describe("en vivo", () => {
  it("la que se mueve sola cambia de columna sin recargar todo y dice por qué un momento", async () => {
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E2, anterior_id: E1, origen: "AUTO", motivo: "ARMO_CARRITO" } });
    expect(nombresEn("Armando pedido")[0]).toBe(C1);
    expect(within(li(C1)).getByText("Armó un carrito")).toBeInTheDocument();
    expect(llamadas("tablero")).toHaveLength(1);
    columnas = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(ARMANDO, [ana(), tarjeta(C3, "Carla")]), columna(PERDIDO, [])];
    await act(() => vi.advanceTimersByTimeAsync(7_000));
    expect(screen.queryByText("Armó un carrito")).not.toBeInTheDocument();
  });

  it("con una etapa que no conoce relee el tablero en vez de perder la tarjeta", async () => {
    await montar();
    const NUEVA = etapa("44444444-4444-4444-8444-444444444444", "Presupuesto");
    columnas = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(NUEVA, [ana()]), columna(ARMANDO, []), columna(PERDIDO, [])];
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: NUEVA.id, origen: "AUTO", motivo: "PAGO" } });
    expect(await screen.findByRole("region", { name: /^Presupuesto,/ })).toBeInTheDocument();
    expect(nombresEn("Presupuesto")).toEqual([C1]);
  });

  it("si la movió otra persona el motivo no viaja: la marca lo dice sin quedar vacía", async () => {
    await montar();
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E2, origen: "PERSONA", motivo: null } });
    expect(within(li(C1)).getByText("La movió una persona")).toBeInTheDocument();
  });

  it("mientras se arrastra no se mueve nada bajo el cursor", async () => {
    await montar();
    const dataTransfer = transferencia();
    fireEvent.dragStart(li(C2), { dataTransfer });
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E2, origen: "AUTO", motivo: "PAGO" } });
    await evento({ tipo: "conversacion.oculta", conversacionId: C3 });
    expect(nombresEn("Nuevo")).toEqual([C1, C2]);
    expect(nombresEn("Armando pedido")).toEqual([C3]);
    fireEvent.dragEnd(li(C2), { dataTransfer });
    expect(nombresEn("Armando pedido")).toEqual([C1]);
  });

  it("un mensaje nuevo pone al día el tablero en silencio, y la que dejó de verse sale", async () => {
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    columnas = () => [columna(NUEVO, [{ ...ana(), no_leidos: 3 }]), columna(ARMANDO, []), columna(PERDIDO, [])];
    await evento({ tipo: "mensaje.nuevo", conversacionId: C1, datos: { direccion: "ENTRANTE" } });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(within(li(C1)).getByLabelText("3 sin leer")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Cargando el tablero" })).not.toBeInTheDocument();
    await evento({ tipo: "conversacion.oculta", conversacionId: C1 });
    expect(li(C1)).toBeNull();
  });
});

describe("la conversación al costado y el celular", () => {
  it("se abre sin salir del tablero y al cerrarla el foco vuelve a su tarjeta", async () => {
    await montar();
    const boton = document.querySelector<HTMLElement>(`[data-fila="${C1}"]`)!;
    await userEvent.click(boton);
    const cajon = screen.getByRole("complementary", { name: "Conversación" });
    expect(within(cajon).getByText(`hilo de ${C1}`)).toBeInTheDocument();
    expect(col("Nuevo")).toBeInTheDocument();
    expect(window.location.search).toBe(`?modo=tablero&c=${C1}`);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Conversación" })).not.toBeInTheDocument());
    expect(document.activeElement).toBe(boton);
  });

  it("una columna por vez, con pestañas", async () => {
    await montar();
    expect(col("Nuevo").className).not.toMatch(/(^| )hidden( |$)/);
    expect(col("Armando pedido")).toHaveClass("hidden", "@3xl:flex");
    await userEvent.click(screen.getByRole("tab", { name: /Armando pedido/ }));
    expect(col("Armando pedido").className).not.toMatch(/(^| )hidden( |$)/);
    expect(col("Nuevo")).toHaveClass("hidden");
  });
});

/** Ana ya pasada a «Armando pedido», como la devuelve la API después de moverla. */
const movida = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(ARMANDO, [ana(), tarjeta(C3, "Carla")]), columna(PERDIDO, [])];

describe("cruces entre lo que hace la persona y lo que llega", () => {
  it("si otra persona la mueve mientras la arrastro, al soltar no la piso: mando de dónde la veía", async () => {
    escribir = () => Promise.reject(new ErrorBandeja(409, "ETAPA_CAMBIO", "cambió"));
    await montar();
    const dataTransfer = transferencia();
    fireEvent.dragStart(li(C1), { dataTransfer });
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E3, anterior_id: E1, origen: "PERSONA" } });
    fireEvent.drop(col("Armando pedido"), { dataTransfer });
    expect(puts()).toEqual([[`conversaciones/${C1}/etapa`, { etapa_id: E2, desde_etapa_id: E1 }]]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Alguien la movió antes");
  });

  it("lo mismo si la mueven mientras escribo el motivo de la pérdida", async () => {
    await montar();
    await moverA("Ana", "Perdido");
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E2, anterior_id: E1, origen: "AUTO", motivo: "PAGO" } });
    await userEvent.click(screen.getByRole("button", { name: "Pasar a Perdido" }));
    expect(puts()).toEqual([[`conversaciones/${C1}/etapa`, { etapa_id: E3, desde_etapa_id: E1 }]]);
  });

  it("una lectura que salió antes de guardarse no la devuelve a la columna vieja", async () => {
    let contestar!: () => void;
    const normal = escribir;
    escribir = (ruta, cuerpo) => new Promise((listo) => (contestar = () => listo(normal(ruta, cuerpo))));
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await moverA("Ana", "Armando pedido");
    // Mientras se guarda sale una lectura, que todavía la ve en «Nuevo» y contesta tarde.
    let tarde!: () => void;
    const viejas = inicial();
    const anterior = mocks.pedir.getMockImplementation()!;
    let frenar = true;
    mocks.pedir.mockImplementation((ruta: string, o) => {
      if (ruta !== "tablero") return anterior(ruta, o);
      // La de después no contesta: se mira lo que deja la vieja.
      if (!frenar) return new Promise(() => undefined);
      frenar = false;
      return new Promise((listo) => (tarde = () => listo({ columnas: viejas })));
    });
    await evento({ tipo: "mensaje.nuevo", conversacionId: C2, datos: { direccion: "ENTRANTE" } });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    columnas = movida;
    await act(async () => contestar());
    await act(async () => tarde());
    expect(nombresEn("Armando pedido")).toContain(C1);
    expect(nombresEn("Nuevo")).not.toContain(C1);
  });

  it("el evento atrasado de un movimiento anterior no la hace volver", async () => {
    await montar();
    columnas = movida;
    await moverA("Ana", "Armando pedido");
    await screen.findByRole("button", { name: "Deshacer" });
    // Llega el aviso de un cambio de antes (salía de «Armando pedido» y la dejaba en «Nuevo»).
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E3, anterior_id: E1, origen: "PERSONA" } });
    expect(nombresEn("Armando pedido")).toContain(C1);
  });

  /** La columna de destino tiene más de una página y, al releer, la movida queda afuera de la primera. */
  const conDestinoLargo = () => [columna(NUEVO, [tarjeta(C2, "Bruno")]), columna(ARMANDO, [tarjeta(C3, "Carla"), tarjeta("55555555-5555-4555-8555-555555555555", "Dora")], { total: 40, siguiente: "cur" }), columna(PERDIDO, [])];

  it("la que moví no desaparece porque la relectura la deje fuera de la primera página, y se puede deshacer", async () => {
    await montar();
    columnas = conDestinoLargo;
    await moverA("Ana", "Armando pedido");
    await screen.findByRole("button", { name: "Deshacer" });
    await waitFor(() => expect(col("Armando pedido")).toHaveAccessibleName("Armando pedido, 40 conversaciones"));
    expect(nombresEn("Armando pedido")).toContain(C1);
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(puts().at(-1)).toEqual([`conversaciones/${C1}/etapa`, { etapa_id: E1, desde_etapa_id: E2 }]);
  });

  it("si después se cerró o cambió, ya no se la retiene", async () => {
    await montar();
    columnas = conDestinoLargo;
    await moverA("Ana", "Armando pedido");
    await screen.findByRole("button", { name: "Deshacer" });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await evento({ tipo: "conversacion.cambio", conversacionId: C1, datos: { cambio: "estado" } });
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(li(C1)).toBeNull();
  });

  it("«Deshacer» funciona aunque la tarjeta ya no esté cargada", async () => {
    await montar();
    columnas = conDestinoLargo;
    await moverA("Ana", "Armando pedido");
    await screen.findByRole("button", { name: "Deshacer" });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await evento({ tipo: "conversacion.cambio", conversacionId: C1, datos: { cambio: "etiquetas" } });
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(puts().at(-1)).toEqual([`conversaciones/${C1}/etapa`, { etapa_id: E1, desde_etapa_id: E2 }]);
  });

  it("la página siguiente que llega durante una relectura no se pierde ni duplica tarjetas", async () => {
    let llega!: () => void;
    columnas = () => [columna(NUEVO, [ana()], { total: 3, siguiente: "cur" }), columna(ARMANDO, [tarjeta(C3, "Carla")])];
    // La página trae también una que mientras tanto pasó a otra columna.
    paginas = () => new Promise((listo) => (llega = () => listo({ items: [tarjeta(C2, "Bruno"), tarjeta(C3, "Carla")], siguiente: null })));
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Ver más" }));
    await act(async () => llega());
    expect(nombresEn("Nuevo")).toEqual([C1, C2]);
    expect(nombresEn("Armando pedido")).toEqual([C3]);
  });

  it("la página que llega mientras la relectura trae las anteriores no se pierde", async () => {
    const D = "55555555-5555-4555-8555-555555555555";
    columnas = () => [columna(NUEVO, [ana()], { total: 3, siguiente: "cur" }), columna(ARMANDO, [])];
    let frenar = false;
    let llega: (() => void) | undefined;
    paginas = (_, consulta) => {
      if (consulta.get("cursor") === "cur2") return { items: [tarjeta(D, "Dora")], siguiente: null };
      const pagina = { items: [tarjeta(C2, "Bruno")], siguiente: "cur2" };
      if (!frenar) return pagina;
      frenar = false;
      return new Promise((listo) => (llega = () => listo(pagina)));
    };
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole("button", { name: "Ver más" }));
    expect(await screen.findByText("Bruno")).toBeInTheDocument();
    frenar = true;
    await evento({ tipo: "mensaje.nuevo", conversacionId: C1, datos: { direccion: "ENTRANTE" } });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ver más" })));
    await act(async () => llega!());
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(nombresEn("Nuevo")).toEqual([C1, C2, D]);
  });

  it("con dos avisos seguidos de la misma tarjeta no anuncia un movimiento que no hizo", async () => {
    escribir = () => new Promise(() => undefined);
    await montar();
    const boton = () => document.querySelector<HTMLElement>(`[data-fila="${C1}"]`)!;
    fireEvent.keyDown(boton(), { key: "ArrowRight", shiftKey: true });
    await act(async () => void fireEvent.keyDown(boton(), { key: "ArrowLeft", shiftKey: true }));
    expect(puts()).toHaveLength(1);
    expect(screen.queryByText("Moviste la conversación de Ana a Nuevo.")).not.toBeInTheDocument();
  });

  it("la tarjeta enfocada que se mueve sola no pierde el foco", async () => {
    await montar();
    const boton = () => document.querySelector<HTMLElement>(`[data-fila="${C1}"]`)!;
    boton().focus();
    await evento({ tipo: "conversacion.etapa", conversacionId: C1, datos: { etapa_id: E2, anterior_id: E1, origen: "AUTO", motivo: "PAGO" } });
    expect(document.activeElement).toBe(boton());
  });

  it("sin conexión el tablero no queda viejo en silencio", async () => {
    await montar();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fallaDeLectura = new ErrorBandeja(0, null, "Sin conexión");
    const anterior = mocks.pedir.getMockImplementation()!;
    mocks.pedir.mockImplementation((ruta: string, o) => (ruta === "contadores" ? Promise.reject(fallaDeLectura) : anterior(ruta, o)));
    await evento({ tipo: "mensaje.nuevo", conversacionId: C1, datos: { direccion: "ENTRANTE" } });
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

describe("la próxima acción desde la tarjeta", () => {
  const conAccion = (accion: Tarjeta["accion"], extra: Partial<Tarjeta> = {}) => {
    columnas = () => [columna(NUEVO, [{ ...ana(), accion, ...extra }, tarjeta(C2, "Bruno")]), columna(ARMANDO, []), columna(PERDIDO, [])];
  };
  const VENTANA = { aplica: true, abierta: true, vence_en: null };
  beforeEach(() => mocks.hacer.mockReset());

  it("pasar de etapa la mueve ahí mismo, sin abrirla, y se puede deshacer", async () => {
    conAccion({ tipo: "ETAPA", etapa: ARMANDO, desde_etapa_id: E1 });
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Pasar a Armando pedido (Ana)" }));
    expect(within(col("Armando pedido")).getByText("Ana")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pasar a Armando pedido (Ana)" })).toBeNull();
    expect(await screen.findByRole("button", { name: "Deshacer" })).toBeInTheDocument();
    expect(screen.queryByText(`hilo de ${C1}`)).toBeNull();
  });

  it("preparar respuesta abre la conversación y lo hace ahí, una sola vez", async () => {
    conAccion({ tipo: "RESPONDER" }, { ventana: VENTANA });
    await montar();
    fireEvent.click(screen.getByRole("button", { name: "Preparar respuesta (Ana)" }));
    expect(await screen.findByText(`hilo de ${C1}`)).toBeInTheDocument();
    await waitFor(() => expect(mocks.hacer.mock.calls).toEqual([[C1]]));
  });

  it("abrir la tarjeta sin tocar el botón no hace nada", async () => {
    conAccion({ tipo: "RESPONDER" }, { ventana: VENTANA });
    await montar();
    fireEvent.click(screen.getByText("Ana"));
    expect(await screen.findByText(`hilo de ${C1}`)).toBeInTheDocument();
    expect(mocks.hacer).not.toHaveBeenCalled();
  });

  it("no se ofrece responder con la ventana cerrada, ni nada en solo lectura", async () => {
    conAccion({ tipo: "RESPONDER" }, { ventana: { ...VENTANA, abierta: false } });
    const { unmount } = await montar();
    expect(screen.queryByRole("button", { name: /Preparar respuesta/ })).toBeNull();
    unmount();
    conAccion({ tipo: "ETAPA", etapa: ARMANDO, desde_etapa_id: E1 });
    await montar({ soloLectura: true });
    expect(screen.queryByRole("button", { name: /Pasar a Armando/ })).toBeNull();
  });
});
