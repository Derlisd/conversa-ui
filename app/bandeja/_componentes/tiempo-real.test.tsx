// @vitest-environment jsdom
/** La aplicación entera con el cliente de verdad: solo es falso `fetch` (los datos, las señales y el flujo de eventos). */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leerEntrada, vaciarEntradas } from "@/lib/bandeja/redactor";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { AplicacionBandeja, type Contexto } from "./aplicacion";
import { C1, C2, C3, fila, U1 } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), irA: vi.fn() }));
vi.mock("@/lib/bandeja/navegar", () => ({ irA: mocks.irA }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => {
  const falsa = await (await import("./pruebas-comunes")).navegacionFalsa();
  return { ...falsa, useRouter: () => ({ refresh: mocks.refresh }) };
});

const YO = "9a1b2c3d-0000-4000-8000-000000000001";
const PERSONA = `empresa:${YO}`;
const enc = new TextEncoder();
const permisos = { puede_tomar: true, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const mia = { usuario_id: YO, nombre: "Persona dos" };

type Pedido = { metodo: string; ruta: string; cuerpo?: unknown };
let pedidos: Pedido[];
let flujos: { emitir(t: string): void; cortar(): void; signal: AbortSignal; url: string }[];
let estadoFlujo: number;
/** La sesión del navegador ya es de otra persona. */
let otraSesion: boolean;
/** De quién dijo ser la pantalla en cada pedido. */
let personas: (string | null)[];
let filas: FilaBandeja[];
let contadores: Record<string, unknown>;
let mensajes: Record<string, unknown>[];
let ocultas: Set<string>;
let fallaPresencia: boolean;
/** Lo que contesta la API a una lectura, si no es lo normal. */
let fallas: Map<string, () => Response | Promise<Response>>;
/** Lo que contesta la API al mandar un mensaje. */
let alEnviar: () => Response | Promise<Response>;

const mensaje = (id: string, texto: string, extra: object = {}) => ({ clase: "mensaje", id, conversacion_id: C1, fecha: "2026-12-01T10:00:00.000Z", direccion: "ENTRANTE", tipo: "TEXTO", texto, transcripcion: null, adjunto: null, ubicacion: null, estado: "ENTREGADO", error_legible: null, plantilla: false, autor: { tipo: "cliente" }, ...extra });
const json = (c: unknown, status = 200) => Response.json(c, { status });

async function fetchFalso(entrada: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(entrada, "http://localhost");
  const metodo = init.method ?? "GET";
  personas.push(new Headers(init.headers).get("x-bandeja-persona"));
  if (otraSesion) return new Response(null, { status: 401, headers: { "X-Bandeja-Otra-Persona": "1" } });
  if (url.pathname === "/bandeja/api/eventos") {
    if (estadoFlujo !== 200) return new Response(null, { status: estadoFlujo });
    let control!: ReadableStreamDefaultController<Uint8Array>;
    const cuerpo = new ReadableStream<Uint8Array>({ start: (c) => void (control = c) });
    const signal = init.signal!;
    signal.addEventListener("abort", () => control.error(new DOMException("abort", "AbortError")));
    flujos.push({ url: entrada, signal, emitir: (t) => control.enqueue(enc.encode(t)), cortar: () => control.error(new TypeError("network error")) });
    return new Response(cuerpo);
  }
  const ruta = url.pathname.replace("/bandeja/api/", "").replace("datos/", "");
  pedidos.push({ metodo, ruta, cuerpo: typeof init.body === "string" ? JSON.parse(init.body) : undefined });
  if (metodo === "GET" && fallas.has(ruta)) return fallas.get(ruta)!();
  if (ruta === "senales") return json({});
  if (/\/(viendo|escribiendo|leida)$/.test(ruta)) return new Response(null, { status: 204 });
  if (ruta === "presencia") return metodo === "PUT" && fallaPresencia ? json({ message: "x" }, 500) : json({ estado: "DISPONIBLE" });
  if (ruta === "conversaciones") return json({ items: filas, siguiente: null, parcial: false });
  if (ruta === "contadores") return json(contadores);
  if (ruta === "personas") return json({ items: [{ usuario_id: U1, nombre: "Persona uno" }], total: 1, pagina: 1, tamanio: 100 });
  const [, id, sub] = /^conversaciones\/([^/]+)(?:\/(.*))?$/.exec(ruta) ?? [];
  if (sub === "mensajes") return alEnviar();
  if (sub === "panel") return json({ tarjetas: [] });
  if (id && ocultas.has(id)) return json({ codigo: "CONVERSACION_NO_ENCONTRADA" }, 404);
  if (id && !sub) {
    const f = filas.find((x) => x.id === id) ?? fila(id, "Cliente uno");
    return json({ ...f, canal: { ...f.canal, capacidades: { plantillas: false, adjuntos: false, imagenes_salientes: [], ventana_24h: false } }, contacto: { id: "p", nombre: f.contacto.nombre, telefono_e164: null }, permisos });
  }
  if (sub === "hilo") return json({ items: [...mensajes].reverse(), siguiente: null, leido_hasta: "2027-01-01T00:00:00.000Z" });
  return json([]);
}

const cuantos = (ruta: string) => pedidos.filter((p) => p.metodo === "GET" && p.ruta === ruta).length;
const evento = (tipo: string, conversacionId: string, extra: object = {}) => `event: bandeja\ndata: ${JSON.stringify({ tipo, conversacionId, ...extra })}\n\n`;
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const emitir = async (t: string) => {
  act(() => flujos.at(-1)!.emitir(t));
  await pasar(0);
};
const nombresEnLista = () => within(screen.getByRole("list", { name: "Conversaciones" })).getAllByRole("listitem").map((li) => /Cliente (?:uno|dos|tres)/.exec(li.textContent!)![0]);

/** Todo cargado y la primera recarga (la de la conexión) ya hecha. */
async function abrir(ruta = "/bandeja", extra: Partial<Contexto> = {}) {
  window.history.replaceState(null, "", ruta);
  const r = render(<AplicacionBandeja persona={PERSONA} contexto={{ yo: YO, rol: "ADMIN", soloLectura: false, ...extra }} />);
  await pasar(0);
  if (flujos.length) await emitir("event: listo\nid: ep000000.1.aaaaaaaa\ndata: {}\n\n");
  await pasar(5000);
  pedidos = [];
  return r;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vaciarEntradas();
  mocks.refresh.mockReset();
  mocks.irA.mockReset();
  otraSesion = false;
  personas = [];
  pedidos = [];
  flujos = [];
  estadoFlujo = 200;
  filas = [fila(C1, "Cliente uno"), fila(C2, "Cliente dos")];
  contadores = { mias: 2, sin_asignar: 1, equipo: 3, todas: 4, bot: 0, pospuestas: 0, no_leidas_mias: 0 };
  mensajes = [mensaje("m1", "Hola")];
  ocultas = new Set();
  fallaPresencia = false;
  fallas = new Map();
  alEnviar = () => json({ message: "No se pudo." }, 409);
  vi.stubGlobal("fetch", vi.fn(fetchFalso));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("eventos", () => {
  it("un mensaje nuevo en la abierta se ve ya, y la lista y los contadores en menos de 2 s; el panel no se pide", async () => {
    await abrir(`/bandeja?c=${C1}`);
    mensajes.push(mensaje("m2", "¿Siguen ahí?", { fecha: "2026-12-01T10:05:00.000Z" }));
    filas = [fila(C1, "Cliente uno", { no_leidos: 1 }), filas[1]];
    contadores = { ...contadores, no_leidas_mias: 3 };
    await emitir(evento("mensaje.nuevo", C1, { datos: { mensajeId: "m2", direccion: "ENTRANTE" } }));
    expect(screen.getByText("¿Siguen ahí?")).toBeInTheDocument();
    await pasar(1000);
    expect([cuantos("conversaciones"), cuantos("contadores"), cuantos(`conversaciones/${C1}/panel`)]).toEqual([1, 1, 0]);
    expect(screen.getByLabelText("1 sin leer")).toBeInTheDocument();
    expect(document.title).toBe("(3) Bandeja — Novasis Conecta");
  });

  it("el estado de un mensaje relee el hilo y nada más", async () => {
    await abrir(`/bandeja?c=${C1}`);
    await emitir(evento("mensaje.estado", C1, { datos: { mensajeId: "m1", estado: "LEIDO" } }));
    await pasar(5000);
    expect(pedidos.filter((p) => p.metodo === "GET").map((p) => p.ruta)).toEqual([`conversaciones/${C1}/hilo`]);
  });

  it("varios eventos y varios «recargar» en 500 ms son una sola recarga", async () => {
    await abrir();
    for (let i = 0; i < 5; i++) {
      await emitir(evento("mensaje.nuevo", C2) + "event: recargar\ndata: {}\n\n");
      await pasar(80);
    }
    await pasar(5000);
    expect([cuantos("conversaciones"), cuantos("contadores")]).toEqual([1, 1]);
  });

  it("recargar relee lista, contadores e hilo", async () => {
    await abrir(`/bandeja?c=${C1}`);
    await emitir("event: recargar\ndata: {}\n\n");
    await pasar(1000);
    expect([cuantos("conversaciones"), cuantos("contadores"), cuantos(`conversaciones/${C1}/hilo`)]).toEqual([1, 1, 1]);
  });
});

describe("cambia el modo con la pantalla abierta", () => {
  const campo = () => screen.getByRole("textbox", { name: "Mensaje para el cliente" });

  it("en «recargar» los contadores traen el modo nuevo: lo decide el servidor, y lo escrito sigue", async () => {
    const { rerender } = await abrir(`/bandeja?c=${C1}`);
    fireEvent.change(campo(), { target: { value: "A medio escribir" } });
    await emitir("event: recargar\ndata: {}\n\n");
    await pasar(1000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    contadores = { ...contadores, modo: "CHATWOOT", permisos: { puede_tomar: false, puede_reasignar: false } };
    await emitir("event: recargar\ndata: {}\n\n");
    await pasar(5000);
    expect(mocks.refresh).toHaveBeenCalled();
    const con = (soloLectura: boolean) => <AplicacionBandeja persona={PERSONA} contexto={{ yo: YO, rol: "ADMIN", soloLectura }} />;
    rerender(con(true));
    await pasar(5000);
    expect(screen.getByText("A medio escribir")).toBeInTheDocument();
    mocks.refresh.mockReset();
    // Ya coinciden: no se vuelve a preguntar.
    await emitir("event: recargar\ndata: {}\n\n");
    await pasar(5000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    contadores = { ...contadores, modo: "CONECTA" };
    rerender(con(false));
    await pasar(5000);
    expect(campo()).toHaveValue("A medio escribir");
  });

  it.each([
    [409, "BANDEJA_EN_MODO_CHATWOOT"],
    [403, "BANDEJA_SOLO_ADMIN"],
  ])("un envío rechazado con %i %s también lo pregunta, sin perder el texto", async (status, codigo) => {
    await abrir(`/bandeja?c=${C1}`);
    alEnviar = () => json({ codigo, message: "La empresa atiende desde otra herramienta." }, status);
    fireEvent.change(campo(), { target: { value: "No se pierde" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    await pasar(1000);
    expect(mocks.refresh).toHaveBeenCalled();
    expect(campo()).toHaveValue("No se pierde");
  });
});

it("un canal que se cae se avisa sin que llegue ningún evento, y el aviso se va cuando lo arreglan", async () => {
  await abrir("/bandeja", { rol: "AGENTE" });
  expect(screen.queryByText(/dejó de funcionar/)).toBeNull();
  contadores = { ...contadores, canales_caidos: [{ id: "k1", nombre: "+15550001111", tipo: "WHATSAPP", de_meta: true }] };
  await pasar(61_000);
  expect(screen.getByText(/WhatsApp \+15550001111 dejó de funcionar/)).toBeInTheDocument();
  contadores = { ...contadores, canales_caidos: [] };
  await pasar(61_000);
  expect(screen.queryByText(/dejó de funcionar/)).toBeNull();
});

it("si lo que mandé falló, la conversación vuelve a «sin responder» en la lista y en los contadores abiertos", async () => {
  await abrir(`/bandeja?c=${C1}`);
  filas = [fila(C1, "Cliente uno", { prioridad: { puntaje: 10_004, motivo: "ESPERANDO", texto: "Esperando hace 4 min" } }), filas[1]];
  contadores = { ...contadores, mias: 7 };
  // El mensaje falla y la API recalcula la conversación.
  await emitir(evento("mensaje.estado", C1, { datos: { mensajeId: "m1", estado: "FALLIDO" } }));
  await emitir(evento("conversacion.cambio", C1, { asignadoA: YO, datos: { cambio: "respuesta" } }));
  await pasar(1500);
  expect(within(screen.getByRole("list", { name: "Conversaciones" })).getByText("Esperando hace 4 min")).toBeInTheDocument();
  expect(within(screen.getAllByRole("navigation", { name: "Pestañas" })[0]).getByRole("button", { name: /Mías/ })).toHaveTextContent("7");
});

describe("la lista no se mueve sola", () => {
  const nuevoOrden = () => void (filas = [fila(C3, "Cliente tres"), fila(C2, "Cliente dos", { no_leidos: 4 }), fila(C1, "Cliente uno")]);

  it("sin nadie encima entra el orden nuevo", async () => {
    await abrir();
    nuevoOrden();
    await emitir(evento("mensaje.nuevo", C3));
    await pasar(1000);
    expect(nombresEnLista()).toEqual(["Cliente tres", "Cliente dos", "Cliente uno"]);
  });

  it("con el cursor encima se actualiza en su lugar, ofrece el cambio y lo aplica al salir", async () => {
    await abrir();
    const lista = screen.getByRole("list", { name: "Conversaciones" });
    fireEvent.pointerEnter(lista.parentElement!.parentElement!, { pointerType: "mouse" });
    nuevoOrden();
    await emitir(evento("mensaje.nuevo", C3));
    await pasar(1000);
    expect(nombresEnLista()).toEqual(["Cliente uno", "Cliente dos"]);
    expect(screen.getByLabelText("4 sin leer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hay cambios: actualizar" })).toBeInTheDocument();
    fireEvent.pointerLeave(lista.parentElement!.parentElement!, { pointerType: "mouse" });
    expect(nombresEnLista()).toEqual(["Cliente tres", "Cliente dos", "Cliente uno"]);
    expect(screen.queryByRole("button", { name: "Hay cambios: actualizar" })).toBeNull();
  });

  it("con filas marcadas no reordena ni pierde la selección; al soltarla se acomoda", async () => {
    await abrir();
    fireEvent.click(screen.getByRole("checkbox", { name: "Seleccionar la conversación de Cliente dos" }));
    nuevoOrden();
    await emitir(evento("mensaje.nuevo", C3));
    await pasar(1000);
    expect(nombresEnLista()).toEqual(["Cliente uno", "Cliente dos"]);
    const casilla = screen.getByRole("checkbox", { name: "Seleccionar la conversación de Cliente dos" });
    expect(casilla).toBeChecked();
    fireEvent.click(casilla);
    expect(nombresEnLista()).toEqual(["Cliente tres", "Cliente dos", "Cliente uno"]);
  });
});

describe("deja de verse", () => {
  it("la fila se va y la abierta lo dice, sin perder lo que se escribía", async () => {
    await abrir(`/bandeja?c=${C1}`);
    fireEvent.change(screen.getByRole("textbox", { name: "Mensaje para el cliente" }), { target: { value: "Ya te lo preparo" } });
    ocultas.add(C1);
    filas = [filas[1]];
    await emitir(evento("conversacion.oculta", C1));
    expect(nombresEnLista()).toEqual(["Cliente dos"]);
    expect(screen.getByText("Ya no tenés acceso a esta conversación")).toBeInTheDocument();
    expect(screen.queryByRole("log")).toBeNull();
    expect(within(screen.getByRole("region", { name: "Lo que no se envió" })).getByText("Ya te lo preparo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
    expect(leerEntrada(`${YO}:${C1}`).borrador.texto).toBe("Ya te lo preparo");
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(screen.queryByRole("region", { name: "Lo que no se envió" })).toBeNull();
  });

  const mandar = async (texto: string) => {
    fireEvent.change(screen.getByRole("textbox", { name: "Mensaje para el cliente" }), { target: { value: texto } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await pasar(0);
  };

  it("lo que estaba saliendo sigue a la vista, y si falla lo dice ahí", async () => {
    let responder!: (r: Response) => void;
    alEnviar = () => new Promise((ok) => (responder = ok));
    await abrir(`/bandeja?c=${C1}`);
    await mandar("Va en camino");
    ocultas.add(C1);
    await emitir(evento("conversacion.oculta", C1));
    const zona = () => within(screen.getByRole("region", { name: "Lo que no se envió" }));
    expect(zona().getByText("Va en camino")).toBeInTheDocument();
    responder(json({ codigo: "SIN_PERMISO", message: "Ya no podés responderla." }, 403));
    await pasar(0);
    expect(zona().getByRole("alert")).toHaveTextContent("Ya no podés responderla.");
    expect(zona().getByText("Va en camino")).toBeInTheDocument();
  });

  it("si se registró pero falló cuando ya no se veía, también lo dice", async () => {
    let responder!: (r: Response) => void;
    alEnviar = () => new Promise((ok) => (responder = ok));
    await abrir(`/bandeja?c=${C1}`);
    await mandar("Va en camino");
    ocultas.add(C1);
    await emitir(evento("conversacion.oculta", C1));
    responder(json({ id: "m9", estado: "FALLIDO", fecha: "2026-12-01T10:06:00.000Z", autor_usuario_id: YO }));
    await pasar(0);
    expect(screen.getByText("Tu mensaje a Cliente uno no salió.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByText("Tu mensaje a Cliente uno no salió.")).toBeNull();
  });

  it("un envío dudoso sigue dudoso cuando llega otro mensaje", async () => {
    alEnviar = () => Promise.reject(new TypeError("red"));
    await abrir(`/bandeja?c=${C1}`);
    await mandar("Dudoso");
    expect(screen.getAllByText(/No sabemos si salió/).length).toBeGreaterThan(0);
    mensajes.push(mensaje("m2", "Dudoso", { fecha: new Date().toISOString() }));
    await emitir(evento("mensaje.nuevo", C1, { datos: { mensajeId: "m2", direccion: "ENTRANTE" } }));
    await pasar(4000);
    expect(screen.getAllByText("Dudoso")).toHaveLength(2);
    expect(leerEntrada(`${YO}:${C1}`).envio?.fase).toBe("incierto");
    expect(pedidos.filter((p) => p.ruta.endsWith("/mensajes"))).toHaveLength(1);
  });

  it("si vuelve a verse, se abre sola, y el panel del cliente se cierra y vuelve con ella", async () => {
    await abrir(`/bandeja?c=${C1}`);
    expect(screen.getByRole("complementary", { name: "Cliente" })).toBeInTheDocument();
    ocultas.add(C1);
    await emitir(evento("conversacion.oculta", C1));
    expect(screen.queryByRole("complementary", { name: "Cliente" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cliente" })).toBeNull();
    ocultas.clear();
    await emitir(evento("conversacion.cambio", C1, { datos: { cambio: "asignacion" }, asignadoA: YO }));
    expect(screen.getByRole("log")).toHaveTextContent("Hola");
    expect(screen.getByRole("complementary", { name: "Cliente" })).toBeInTheDocument();
  });
});

describe("la conexión", () => {
  it("una sola por pestaña, que se cierra al salir", async () => {
    const { unmount } = await abrir(`/bandeja?c=${C1}`);
    expect(flujos).toHaveLength(1);
    unmount();
    expect(flujos[0].signal.aborted).toBe(true);
    await pasar(60_000);
    expect(flujos).toHaveLength(1);
  });

  it("un corte dice «Reconectando…» y al volver relee", async () => {
    await abrir();
    act(() => flujos[0].cortar());
    await pasar(0);
    expect(screen.getByText("Reconectando…")).toBeInTheDocument();
    await pasar(1500);
    await emitir("event: listo\nid: ep000000.1.aaaaaaaa\ndata: {}\n\n");
    expect(screen.queryByText("Reconectando…")).toBeNull();
    await pasar(1000);
    expect(cuantos("conversaciones")).toBe(1);
  });

  it("abierta en otra pestaña: «Usar acá» la trae sin recargar la página", async () => {
    await abrir();
    await emitir("event: reemplazada\ndata: {}\n\n");
    expect(screen.getByRole("alert")).toHaveTextContent("La bandeja está abierta en otra pestaña");
    fireEvent.click(screen.getByRole("button", { name: "Usar acá" }));
    await pasar(0);
    expect(flujos).toHaveLength(2);
    expect(screen.queryByText("La bandeja está abierta en otra pestaña")).toBeNull();
  });

  it("sin sesión lo dice, y al volver a la pestaña después de entrar se reconecta", async () => {
    estadoFlujo = 401;
    await abrir();
    expect(screen.getByText("Tu sesión venció")).toBeInTheDocument();
    estadoFlujo = 200;
    act(() => void window.dispatchEvent(new Event("focus")));
    await pasar(0);
    expect(flujos).toHaveLength(1);
    expect(screen.queryByText("Tu sesión venció")).toBeNull();
  });

  it("sin acceso, lo decide de nuevo el servidor", async () => {
    estadoFlujo = 403;
    await abrir();
    expect(mocks.refresh).toHaveBeenCalled();
  });
});

describe("la persona de esta pantalla", () => {
  const escribir = () => fireEvent.change(screen.getByRole("textbox", { name: "Mensaje para el cliente" }), { target: { value: "Ya te lo preparo" } });
  const limpia = () => {
    expect(document.body).not.toHaveTextContent("Cliente uno");
    expect(document.body).not.toHaveTextContent("Hola");
    expect(leerEntrada(`${YO}:${C1}`).borrador.texto).toBe("");
  };
  /** Los mensajes entre pestañas llegan por fuera de los relojes falsos. */
  const desdeOtra = async (aviso: object) => {
    const otra = new BroadcastChannel("bandeja-persona");
    otra.postMessage(aviso);
    vi.useRealTimers();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    vi.useFakeTimers();
    otra.close();
  };

  it.each([
    ["se cierra la sesión", { salio: true }, "/entrar"],
    ["entra otra persona", { entro: "empresa:otra" }, "/bandeja"],
    ["entra la misma persona con otra empresa", { entro: `otra-empresa:${YO}` }, "/bandeja"],
  ])("si en otra pestaña %s, se limpia y vuelve a empezar", async (_, aviso, destino) => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    otraSesion = "entro" in aviso;
    await desdeOtra(aviso);
    limpia();
    expect(mocks.irA).toHaveBeenCalledExactlyOnceWith(destino);
  });

  it("un aviso viejo de otra pestaña no vacía: se le pregunta al servidor, y no se contesta con otro aviso", async () => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    const llego = vi.fn();
    const oyente = new BroadcastChannel("bandeja-persona");
    oyente.onmessage = (e) => llego(e.data);
    await desdeOtra({ entro: `otra-empresa:${YO}` });
    oyente.close();
    expect(cuantos("contadores")).toBe(1);
    expect(screen.getByDisplayValue("Ya te lo preparo")).toBeInTheDocument();
    expect(mocks.irA).not.toHaveBeenCalled();
    expect(llego).toHaveBeenCalledExactlyOnceWith({ entro: `otra-empresa:${YO}` });
    // Ya se aclaró: el próximo evento no vuelve a preguntar.
    await emitir(evento("presencia.viendo", C1, { datos: { usuarioId: U1 } }));
    expect(cuantos("contadores")).toBe(1);
  });

  it.each([
    ["un 5xx", () => json({}, 502)],
    ["la red cortada", () => Promise.reject(new TypeError("network error"))],
  ])("si la comprobación falla por %s no se vacía, y se repite con el próximo evento", async (_, falla) => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    fallas.set("contadores", falla);
    await desdeOtra({ entro: `otra-empresa:${YO}` });
    expect(screen.getByDisplayValue("Ya te lo preparo")).toBeInTheDocument();
    expect(mocks.irA).not.toHaveBeenCalled();
    expect(cuantos("contadores")).toBe(1);
    otraSesion = true;
    await emitir(evento("presencia.viendo", C1, { datos: { usuarioId: U1 } }));
    limpia();
    expect(mocks.irA).toHaveBeenCalledExactlyOnceWith("/bandeja");
  });

  it("si en otra pestaña vuelve a entrar la misma, no se pierde nada", async () => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    await desdeOtra({ entro: PERSONA });
    expect(screen.getByDisplayValue("Ya te lo preparo")).toBeInTheDocument();
    expect(mocks.irA).not.toHaveBeenCalled();
  });

  it("datos, señales y eventos dicen de quién es la pantalla", async () => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    await pasar(100);
    expect(new Set(personas)).toEqual(new Set([PERSONA]));
  });

  it.each([
    ["las señales", () => pasar(21_000)],
    ["los eventos", () => (act(() => flujos[0].cortar()), pasar(2_000))],
    ["los datos", () => (act(() => void fireEvent.click(screen.getByRole("switch", { name: "Disponible" }))), pasar(0))],
  ])("si nadie avisó, se entera por %s", async (_, provocar) => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    otraSesion = true;
    await provocar();
    limpia();
    expect(mocks.irA).toHaveBeenCalledExactlyOnceWith("/bandeja");
  });

  it("con la sesión vencida de la misma persona, el texto se conserva", async () => {
    await abrir(`/bandeja?c=${C1}`);
    escribir();
    estadoFlujo = 401;
    act(() => flujos[0].cortar());
    await pasar(2_000);
    expect(screen.getByText("Tu sesión venció")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Ya te lo preparo")).toBeInTheDocument();
    expect(mocks.irA).not.toHaveBeenCalled();
  });
});

describe("presencia", () => {
  const senal = (tipo: string, usuarioId: string, ttlSegundos: number) => evento(`presencia.${tipo}`, C1, { datos: { usuarioId, activo: true, ttlSegundos } });

  it("dice quién más mira o escribe, en el hilo y en la fila, y vence", async () => {
    await abrir(`/bandeja?c=${C1}`);
    await emitir(senal("viendo", U1, 30) + senal("viendo", YO, 30));
    await pasar(0);
    expect(screen.getByText("Persona uno está viendo")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Persona uno está viendo" })).toBeInTheDocument();
    await emitir(senal("escribiendo", U1, 6));
    expect(screen.getByText("Persona uno está escribiendo…")).toBeInTheDocument();
    await pasar(6000);
    expect(screen.getByText("Persona uno está viendo")).toBeInTheDocument();
    await pasar(24_000);
    expect(screen.queryByText("Persona uno está viendo")).toBeNull();
  });

  it("mando «viendo» y «escribiendo»; en una nota, no", async () => {
    await abrir(`/bandeja?c=${C2}`);
    await pasar(20_000);
    expect(pedidos).toContainEqual({ metodo: "POST", ruta: `conversaciones/${C2}/viendo`, cuerpo: { activo: true } });
    fireEvent.click(screen.getByRole("button", { name: "Nota interna" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nota interna" }), { target: { value: "interna" } });
    expect(pedidos.some((p) => p.ruta.endsWith("/escribiendo"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Responder" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Mensaje para el cliente" }), { target: { value: "h" } });
    expect(pedidos.filter((p) => p.ruta.endsWith("/escribiendo"))).toHaveLength(1);
  });

  it("en solo lectura no se manda ninguna señal ni se ofrecen presencia y avisos", async () => {
    await abrir(`/bandeja?c=${C1}`, { soloLectura: true });
    await pasar(60_000);
    expect(pedidos.filter((p) => p.metodo !== "GET")).toEqual([]);
    expect(screen.queryByRole("switch", { name: "Disponible" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Activar avisos" })).toBeNull();
  });

  it("Disponible/Ausente se guarda; si falla vuelve al valor anterior y lo dice", async () => {
    await abrir();
    const boton = screen.getByRole("switch", { name: "Disponible" });
    expect(boton).toBeChecked();
    fireEvent.click(boton);
    expect(boton).not.toBeChecked();
    await pasar(0);
    expect(pedidos).toContainEqual({ metodo: "PUT", ruta: "presencia", cuerpo: { estado: "AUSENTE" } });
    fallaPresencia = true;
    fireEvent.click(boton);
    await pasar(0);
    expect(boton).not.toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent("No se guardó");
  });
});

describe("avisos", () => {
  const creadas: { titulo: string; onclick: (() => void) | null }[] = [];
  const asignada = (id: string) => evento("conversacion.cambio", id, { datos: { cambio: "asignacion" }, asignadoA: YO });
  beforeEach(() => {
    creadas.length = 0;
    class Falsa {
      static permission = "granted";
      static requestPermission = vi.fn();
      onclick: (() => void) | null = null;
      close() {}
      constructor(readonly titulo: string) {
        creadas.push(this);
      }
    }
    vi.stubGlobal("Notification", Falsa);
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    vi.spyOn(window, "focus").mockImplementation(() => undefined);
  });

  it("nada hasta «Activar avisos»; después avisa lo que me asigna otra persona y el clic la abre", async () => {
    await abrir();
    await emitir(asignada(C2));
    await pasar(1000);
    expect(creadas).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Activar avisos" }));
    await emitir(evento("conversacion.cambio", C2, { datos: { cambio: "asignacion" }, asignadoA: U1 }) + asignada(C2));
    await pasar(1000);
    expect(creadas.map((n) => n.titulo)).toEqual(["Te asignaron una conversación"]);
    act(() => creadas[0].onclick!());
    expect(window.location.search).toContain(C2);
  });

  it("un mensaje del cliente en una mía avisa, y se apaga por separado", async () => {
    localStorage.setItem(`bandeja:avisos:${YO}`, JSON.stringify({ activos: true, sonido: true }));
    await abrir(`/bandeja?c=${C1}`);
    const entrante = () => emitir(evento("mensaje.nuevo", C2, { asignadoA: YO, datos: { mensajeId: "m5", direccion: "ENTRANTE" } }));
    await entrante();
    await pasar(1500);
    expect(creadas.map((n) => n.titulo)).toEqual(["Mensajes nuevos en una conversación tuya"]);
    fireEvent.keyDown(screen.getByRole("button", { name: "Avisos" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Mensajes nuevos en mis conversaciones" }));
    await pasar(5000);
    await entrante();
    await pasar(1500);
    expect(creadas).toHaveLength(1);
  });

  it("si ya se sabía mía por un evento anterior, un cambio de asignación no avisa aunque no esté en la lista", async () => {
    localStorage.setItem(`bandeja:avisos:${YO}`, JSON.stringify({ activos: true, sonido: true, mensajes: false }));
    await abrir();
    await emitir(evento("conversacion.cambio", C3, { datos: { cambio: "etiquetas" }, asignadoA: YO }));
    await emitir(asignada(C3));
    await pasar(1500);
    expect(creadas).toHaveLength(0);
    await emitir(evento("conversacion.cambio", C3, { datos: { cambio: "asignacion" }, asignadoA: U1 }) + asignada(C3));
    await pasar(1500);
    expect(creadas).toHaveLength(1);
  });

  it("lo que tomo yo, o ya era mío, no avisa", async () => {
    localStorage.setItem(`bandeja:avisos:${YO}`, JSON.stringify({ activos: true, sonido: true }));
    filas = [fila(C1, "Cliente uno", { asignado: mia }), fila(C3, "Cliente tres", { estado: "BOT" })];
    await abrir("/bandeja?p=bot");
    fireEvent.click(screen.getByRole("button", { name: "Tomar la conversación de Cliente tres" }));
    await emitir(asignada(C3) + asignada(C1));
    await pasar(1000);
    expect(creadas).toHaveLength(0);
  });
});

describe("una recarga en vivo que falla se recupera sola, sin otro evento", () => {
  const error = (status: number, cabeceras?: HeadersInit) => () => Response.json({}, { status, headers: cabeceras });
  const novedad = async () => {
    mensajes.push(mensaje("m2", "¿Siguen ahí?", { fecha: "2026-12-01T10:05:00.000Z" }));
    filas = [fila(C1, "Cliente uno", { no_leidos: 7 }), filas[1]];
    contadores = { ...contadores, mias: 9 };
    await emitir(evento("mensaje.nuevo", C1, { datos: { mensajeId: "m2", direccion: "ENTRANTE" } }));
  };

  it.each([
    ["503", error(503)],
    ["429", error(429)],
    ["la red", () => Promise.reject(new TypeError("red"))],
  ])("%s en la lista, el hilo y los contadores", async (_, falla) => {
    await abrir(`/bandeja?c=${C1}`);
    const rutas = ["conversaciones", "contadores", `conversaciones/${C1}/hilo`];
    rutas.forEach((r) => fallas.set(r, falla));
    await novedad();
    await pasar(1000);
    expect(screen.queryByText("¿Siguen ahí?")).toBeNull();
    fallas.clear();
    await pasar(6000);
    expect(screen.getByText("¿Siguen ahí?")).toBeInTheDocument();
    expect(screen.getByLabelText("7 sin leer")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Mías/ })[0]).toHaveTextContent("9");
  });

  it("espera lo que pide la API, aunque lleguen más eventos", async () => {
    await abrir();
    fallas.set("conversaciones", error(429, { "Retry-After": "20" }));
    await emitir(evento("mensaje.nuevo", C2));
    await pasar(1000);
    await emitir(evento("mensaje.nuevo", C2));
    await pasar(17_000);
    expect(cuantos("conversaciones")).toBe(1);
    // Lo que no falló no espera.
    expect(cuantos("contadores")).toBe(2);
    fallas.clear();
    await pasar(8000);
    expect(cuantos("conversaciones")).toBe(2);
  });

  it.each([401, 403, 404])("con %s no insiste", async (status) => {
    await abrir();
    ["conversaciones", "contadores"].forEach((r) => fallas.set(r, error(status)));
    await emitir(evento("mensaje.nuevo", C2));
    await pasar(120_000);
    expect([cuantos("conversaciones"), cuantos("contadores")]).toEqual([1, 1]);
  });

  it("en el hilo abierto, los eventos que llegan mientras tanto también esperan", async () => {
    await abrir(`/bandeja?c=${C1}`);
    fallas.set(`conversaciones/${C1}/hilo`, error(429, { "Retry-After": "20" }));
    await novedad();
    await emitir(evento("mensaje.nuevo", C1) + evento("mensaje.estado", C1, { datos: { mensajeId: "m1" } }));
    await pasar(18_000);
    expect(cuantos(`conversaciones/${C1}/hilo`)).toBe(1);
    fallas.clear();
    await pasar(8000);
    expect(screen.getByText("¿Siguen ahí?")).toBeInTheDocument();
  });

  it("lo que falla en una conversación no demora a otra", async () => {
    await abrir(`/bandeja?c=${C1}`);
    fallas.set(`conversaciones/${C1}/hilo`, error(429, { "Retry-After": "120" }));
    await novedad();
    await pasar(1000);
    fireEvent.click(screen.getAllByRole("button", { name: /Cliente dos/ }).find((b) => b.dataset.fila)!);
    await pasar(1000);
    const antes = cuantos(`conversaciones/${C2}/hilo`);
    await emitir(evento("mensaje.nuevo", C2, { datos: { mensajeId: "m3", direccion: "ENTRANTE" } }));
    await pasar(500);
    expect(cuantos(`conversaciones/${C2}/hilo`)).toBe(antes + 1);
    // Al volver se carga de nuevo, y lo que esperaba la que se cerró no sigue contando.
    fallas.clear();
    fireEvent.click(screen.getAllByRole("button", { name: /Cliente uno/ }).find((b) => b.dataset.fila)!);
    await pasar(1000);
    const previas = cuantos(`conversaciones/${C1}/hilo`);
    await emitir(evento("mensaje.nuevo", C1, { datos: { mensajeId: "m4", direccion: "ENTRANTE" } }));
    await pasar(500);
    expect(cuantos(`conversaciones/${C1}/hilo`)).toBe(previas + 1);
  });

  it("si la persona la carga bien a mano, deja de esperar", async () => {
    await abrir(`/bandeja?c=${C1}`);
    fallas.set(`conversaciones/${C1}/hilo`, error(429, { "Retry-After": "120" }));
    await novedad();
    await pasar(1000);
    fallas.clear();
    fireEvent.click(within(document.querySelector<HTMLElement>("[data-conversacion]")!).getByRole("button", { name: "Actualizar" }));
    await pasar(0);
    await pasar(3000);
    const antes = cuantos(`conversaciones/${C1}/hilo`);
    await emitir(evento("mensaje.nuevo", C1, { datos: { mensajeId: "m4", direccion: "ENTRANTE" } }));
    await pasar(500);
    expect(cuantos(`conversaciones/${C1}/hilo`)).toBe(antes + 1);
  });

  it("también el estado de un mensaje", async () => {
    await abrir(`/bandeja?c=${C1}`);
    fallas.set(`conversaciones/${C1}/hilo`, error(503));
    mensajes = [mensaje("m1", "Hola, corregido")];
    await emitir(evento("mensaje.estado", C1, { datos: { mensajeId: "m1", estado: "LEIDO" } }));
    fallas.clear();
    await pasar(6000);
    expect(screen.getByText("Hola, corregido")).toBeInTheDocument();
  });

  it("si la persona recarga encima de la que iba en vivo, esa también cuenta", async () => {
    filas = [filas[0], fila(C2, "Cliente dos", { estado: "BOT" })];
    await abrir("/bandeja?p=bot");
    let cortar!: () => void;
    fallas.set("conversaciones", () => new Promise((_, mal) => (cortar = () => mal(new DOMException("x", "AbortError")))));
    await novedad();
    await pasar(1000);
    fallas.set("conversaciones", error(503));
    fireEvent.click(screen.getByRole("button", { name: "Tomar la conversación de Cliente dos" }));
    cortar();
    await pasar(100);
    fallas.clear();
    await pasar(6000);
    expect(screen.getByLabelText("7 sin leer")).toBeInTheDocument();
  });
});
