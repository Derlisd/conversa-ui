// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { useConversacion } from "@/lib/bandeja/hilo";
import { crearNombres } from "@/lib/bandeja/nombres";
import { vaciarEntradas } from "@/lib/bandeja/redactor";
import type { DetalleConversacion, EventoHilo, ItemHilo, MensajeHilo, NotaHilo } from "@/lib/bandeja/tipos";
import { Hilo } from "./hilo";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const C = "c1";
const hoy = Date.now();
const hace = (min: number) => new Date(hoy - min * 60_000).toISOString();
const msj = (id: string, min: number, extra: Partial<MensajeHilo> = {}): MensajeHilo => ({
  clase: "mensaje",
  id,
  conversacion_id: C,
  fecha: hace(min),
  direccion: "ENTRANTE",
  tipo: "TEXTO",
  texto: `Texto ${id}`,
  transcripcion: null,
  adjunto: null,
  ubicacion: null,
  estado: "ENTREGADO",
  error_legible: null,
  plantilla: false,
  autor: { tipo: "cliente" },
  ...extra,
});
const mio = (id: string, min: number, extra: Partial<MensajeHilo> = {}) => msj(id, min, { direccion: "SALIENTE", autor: { tipo: "persona", usuario_id: "p1", nombre: "Persona uno" }, ...extra });
const nota = (id: string, min: number, extra: Partial<NotaHilo> = {}): NotaHilo => ({ clase: "nota", id, conversacion_id: C, fecha: hace(min), texto: "Ojo con esto", autor: { tipo: "persona", usuario_id: "p1", nombre: "Persona uno" }, menciones: [], ...extra });
const permisos = { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };

let items: ItemHilo[] = [];
let siguiente: string | null = null;
let leidoHasta: string | null = null;
let viejos: ItemHilo[] = [];
let respuestas: Record<string, unknown> = {};
let permisosDe = permisos;
let pendiente: string | null = null;
const llamadas = (ruta: string) => mocks.pedir.mock.calls.filter(([r]) => r === ruta);

beforeEach(() => {
  vaciarEntradas();
  items = [];
  siguiente = null;
  leidoHasta = hace(0);
  viejos = [];
  respuestas = {};
  permisosDe = permisos;
  pendiente = null;
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { consulta?: URLSearchParams } = {}) => {
    if (ruta in respuestas) {
      const r = respuestas[ruta];
      const v = typeof r === "function" ? r() : r;
      if (v instanceof Error) throw v;
      return v;
    }
    if (ruta === `conversaciones/${C}`) return { id: C, contacto: { id: "p", nombre: "Cliente uno", telefono_e164: null }, permisos: permisosDe, ultimo_entrante_id: null, entrante_pendiente_id: pendiente } as unknown as DetalleConversacion;
    if (ruta === `conversaciones/${C}/hilo`) return o.consulta?.get("cursor") ? { items: viejos, siguiente: null, leido_hasta: leidoHasta } : { items, siguiente, leido_hasta: leidoHasta };
    if (ruta.endsWith("/leida")) return undefined;
    if (ruta === "equipos") return [];
    return { items: [], total: 0, pagina: 1, tamanio: 100 };
  });
});
afterEach(() => vi.restoreAllMocks());

const aCargo = { onLeida: vi.fn(), onVisto: vi.fn(), onCambio: vi.fn() };
let conversacion: ReturnType<typeof useConversacion>;
function Prueba() {
  const propia = useConversacion(C);
  useEffect(() => {
    conversacion = propia;
  });
  return <Hilo conversacion={propia} yo="yo" nombres={NOMBRES.actual} {...aCargo} />;
}
const NOMBRES = { actual: crearNombres() };
/** De viejo a nuevo, como se escriben acá; la API los da al revés. */
async function montar(...lista: ItemHilo[]) {
  NOMBRES.actual = crearNombres();
  items = [...lista].reverse();
  const r = render(<Prueba />);
  if (lista.length) await waitFor(() => expect(r.container.querySelector("[data-item]")).not.toBeNull());
  return r;
}
const item = (clave: string) => document.querySelector<HTMLElement>(`[data-item="${clave}"]`)!;

describe("contenido de cada mensaje", () => {
  it("texto: nunca como HTML, y los enlaces se abren aparte y sin decir de dónde", async () => {
    await montar(msj("1", 1, { texto: "<img src=x onerror=alert(1)> mirá https://ejemplo.com/a?b=1. javascript:alert(1)" }));
    expect(document.querySelector("img")).toBeNull();
    expect(item("mensaje:1")).toHaveTextContent("<img src=x onerror=alert(1)>");
    const enlaces = within(item("mensaje:1")).getAllByRole("link");
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0]).toHaveAttribute("href", "https://ejemplo.com/a?b=1");
    expect(enlaces[0]).toHaveAttribute("rel", "noopener noreferrer");
    expect(enlaces[0]).toHaveAttribute("target", "_blank");
  });

  it("imagen: enlace a la original, directo y sin referente", async () => {
    await montar(msj("1", 1, { tipo: "ADJUNTO", texto: "La foto", adjunto: { mime: "image/jpeg", url: "https://api.ejemplo.com/a/1?exp=1" } }));
    const img = screen.getByRole("img", { name: "Imagen" });
    expect(img).toHaveAttribute("src", "https://api.ejemplo.com/a/1?exp=1");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(img.closest("a")).toHaveAttribute("rel", "noopener noreferrer");
    expect(item("mensaje:1")).toHaveTextContent("La foto");
  });

  it("audio con su transcripción, documento y ubicación", async () => {
    await montar(
      msj("1", 4, { tipo: "ADJUNTO", texto: null, transcripcion: "quiero dos cajas", adjunto: { mime: "audio/ogg; codecs=opus", url: "https://api.ejemplo.com/a/1" } }),
      msj("2", 3, { tipo: "ADJUNTO", texto: null, adjunto: { mime: "application/pdf", url: "https://api.ejemplo.com/a/2" } }),
      msj("3", 2, { tipo: "UBICACION", texto: null, ubicacion: { latitud: -25.3, longitud: -57.6 } }),
    );
    const audio = document.querySelector("audio")!;
    expect(audio).toHaveAttribute("controls");
    expect(audio).toHaveAttribute("src", "https://api.ejemplo.com/a/1");
    expect(item("mensaje:1")).toHaveTextContent("quiero dos cajas");
    expect(screen.getByRole("link", { name: /Documento PDF/ })).toHaveAttribute("href", "https://api.ejemplo.com/a/2");
    expect(screen.getByRole("link", { name: /Ver en el mapa/ }).getAttribute("href")).toContain("-25.3,-57.6");
  });

  it("sin enlace, o con uno que no es web: «Archivo no disponible»", async () => {
    await montar(
      msj("1", 2, { tipo: "ADJUNTO", texto: null, adjunto: { mime: "image/png", url: null } }),
      msj("2", 1, { tipo: "ADJUNTO", texto: null, adjunto: { mime: "application/pdf", url: "javascript:alert(1)" } }),
    );
    expect(screen.getAllByText("Archivo no disponible")).toHaveLength(2);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("si el enlace venció relee la página una sola vez y usa el nuevo", async () => {
    const con = (url: string) => msj("1", 1, { tipo: "ADJUNTO", texto: null, adjunto: { mime: "image/png", url } });
    await montar(con("https://api.ejemplo.com/a/1?exp=1"));
    items = [con("https://api.ejemplo.com/a/1?exp=2")];
    fireEvent.error(screen.getByRole("img", { name: "Imagen" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Imagen" })).toHaveAttribute("src", "https://api.ejemplo.com/a/1?exp=2"));
    expect(llamadas(`conversaciones/${C}/hilo`)).toHaveLength(2);
    items = [con("https://api.ejemplo.com/a/1?exp=3")];
    fireEvent.error(screen.getByRole("img", { name: "Imagen" }));
    expect(await screen.findByText("Archivo no disponible")).toBeInTheDocument();
    expect(llamadas(`conversaciones/${C}/hilo`)).toHaveLength(2);
  });

  it("al releer, el enlace nuevo no vuelve a bajar lo que ya se ve", async () => {
    const con = (url: string) => msj("1", 1, { tipo: "ADJUNTO", texto: null, adjunto: { mime: "audio/ogg", url } });
    await montar(con("https://api.ejemplo.com/a/1?exp=1"));
    items = [con("https://api.ejemplo.com/a/1?exp=2")];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(llamadas(`conversaciones/${C}/hilo`)).toHaveLength(2));
    expect(document.querySelector("audio")).toHaveAttribute("src", "https://api.ejemplo.com/a/1?exp=1");
  });

  it("dice quién escribió cada saliente y marca las plantillas", async () => {
    await montar(mio("1", 3), msj("2", 2, { direccion: "SALIENTE", autor: { tipo: "bot", habilidad: "atencion" } }), msj("3", 1, { direccion: "SALIENTE", plantilla: true, autor: { tipo: "automatizacion", habilidad: "seguimiento" } }));
    expect(item("mensaje:1")).toHaveTextContent("Persona uno");
    expect(item("mensaje:2")).toHaveTextContent("Bot");
    expect(item("mensaje:3")).toHaveTextContent("Automático: Recordatorios");
    expect(item("mensaje:3")).toHaveTextContent("Plantilla");
  });

  it("dice cómo va cada entrega, y si falló por qué", async () => {
    await montar(mio("1", 5, { estado: "ENCOLADO" }), mio("2", 4, { estado: "ENVIADO" }), mio("3", 3, { estado: "ENTREGADO" }), mio("4", 2, { estado: "LEIDO" }), mio("5", 1, { estado: "FALLIDO", error_legible: "El número no existe." }));
    ["Enviando", "Enviado", "Entregado", "Leído"].forEach((t, i) => expect(item(`mensaje:${i + 1}`)).toHaveTextContent(t));
    expect(item("mensaje:5")).toHaveTextContent("Falló: El número no existe.");
  });

  it("notas con otro fondo y sus menciones; eventos y ciclos centrados", async () => {
    const evento: EventoHilo = { clase: "evento", id: "9", conversacion_id: C, fecha: hace(3), tipo: "TOMADA", usuario: { usuario_id: "p1", nombre: "Persona uno" }, detalle: {} };
    await montar({ clase: "ciclo", conversacion_id: C, desde: hace(9), texto: "Conversación del 01/12" }, evento, nota("n", 2, { texto: "Miralo @Persona dos <b>ya</b>", menciones: [{ usuario_id: "p2", nombre: "Persona dos" }] }), nota("s", 1, { autor: { tipo: "sistema" } }));
    expect(item("ciclo:c1")).toHaveTextContent("Conversación del 01/12");
    expect(item("evento:9")).toHaveTextContent("Persona uno tomó la conversación");
    const n = item("nota:n");
    expect(n).toHaveTextContent("Nota interna");
    expect(n.querySelector(".bg-warn-soft")).not.toBeNull();
    expect(within(n).getByText("@Persona dos").tagName).toBe("STRONG");
    expect(n).toHaveTextContent("<b>ya</b>");
    expect(item("nota:s")).toHaveTextContent("Sistema");
  });
});

describe("un envío que falló y pudo haber llegado", () => {
  const incierto = () => mio("1", 1, { estado: "FALLIDO", error_legible: "No se pudo contactar al proveedor.", envio_incierto: true, autor: { tipo: "persona", usuario_id: "p1", nombre: "Persona uno" } });
  const reintentos = () => llamadas("mensajes/1/reintentar");

  it("lo dice, y reintentar pide confirmación explicando que puede llegar dos veces", async () => {
    respuestas["mensajes/1/reintentar"] = { id: "2", estado: "ENCOLADO", fecha: hace(0), autor_usuario_id: "p1" };
    await montar(incierto());
    expect(item("mensaje:1")).toHaveTextContent("Pudo haberle llegado al cliente");
    expect(item("mensaje:1")).not.toHaveTextContent("Falló");
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent(/dos veces/);
    expect(reintentos()).toHaveLength(0);
    fireEvent.click(within(dialogo).getByRole("button", { name: "Volver" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(reintentos()).toHaveLength(0);
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Enviar de nuevo" }));
    await waitFor(() => expect(reintentos()).toHaveLength(1));
    // El que lo reemplaza empieza de cero.
    await waitFor(() => expect(item("mensaje:2")).toHaveTextContent("Enviando"));
  });

  it.each([[{}, true], [{ envio_incierto: true }, true], [{ envio_incierto: false }, false]])("si el reemplazo ya viene fallado (%o), vuelve a preguntar salvo que se sepa que no llegó", async (dato, pregunta) => {
    respuestas["mensajes/1/reintentar"] = { id: "2", estado: "FALLIDO", fecha: hace(0), autor_usuario_id: "p1", ...dato };
    respuestas["mensajes/2/reintentar"] = { id: "3", estado: "ENCOLADO", fecha: hace(0), autor_usuario_id: "p1" };
    await montar(incierto());
    // La relectura no llega: con la red cortándose, lo único que hay es lo que contestó el reintento.
    respuestas[`conversaciones/${C}/hilo`] = new ErrorBandeja(0, null, "");
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Enviar de nuevo" }));
    await waitFor(() => expect(item("mensaje:2")).not.toBeNull());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => void fireEvent.click(within(item("mensaje:2")).getByRole("button", { name: "Reintentar" })));
    expect(llamadas("mensajes/2/reintentar")).toHaveLength(pregunta ? 0 : 1);
    expect(screen.queryByRole("dialog") !== null).toBe(pregunta);
  });

  it("lo que diga la relectura gana sobre lo que se supuso", async () => {
    respuestas["mensajes/1/reintentar"] = { id: "2", estado: "FALLIDO", fecha: hace(0), autor_usuario_id: "p1" };
    await montar(incierto());
    items = [mio("2", 0, { estado: "FALLIDO", error_legible: "El número no existe.", envio_incierto: false }), incierto()];
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Enviar de nuevo" }));
    await waitFor(() => expect(item("mensaje:2")).toHaveTextContent("Falló: El número no existe."));
  });

  it("si mientras se decide se sabe que llegó, la pregunta se cierra", async () => {
    await montar(incierto());
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    await screen.findByRole("dialog");
    items = [mio("1", 1, { estado: "ENTREGADO" })];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it.each([{}, { envio_incierto: false }])("sin el dato, o en falso (%o), es como siempre", async (x) => {
    respuestas["mensajes/1/reintentar"] = { id: "2", estado: "ENCOLADO", fecha: hace(0), autor_usuario_id: "p1" };
    await montar(mio("1", 1, { estado: "FALLIDO", error_legible: "El número no existe.", ...x }));
    expect(item("mensaje:1")).toHaveTextContent("Falló: El número no existe.");
    fireEvent.click(within(item("mensaje:1")).getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(reintentos()).toHaveLength(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("la nota que deja el bot al derivar", () => {
  const delBot = (texto: string) => nota("9", 1, { texto, autor: { tipo: "sistema" } });
  it("no muestra nombres internos ni repite el motivo", async () => {
    await montar(msj("1", 2), delBot("Derivada por el bot: el cliente pidió hablar con una persona.\nResumen: Quiere otro talle.\nConsultas del bot: derivar_a_humano (ok)"));
    expect(item("nota:9")).toHaveTextContent("Resumen: Quiere otro talle.");
    expect(item("nota:9")).not.toHaveTextContent(/derivar_a_humano|Derivada por el bot/);
  });
  it("si no le queda nada, no se dibuja", async () => {
    await montar(msj("1", 2), delBot("Derivada por el bot: el cliente pidió hablar con una persona.\nConsultas del bot: derivar_a_humano (ok)"));
    expect(item("nota:9")).toBeNull();
  });
});

describe("Reintentar", () => {
  const fallido = (id: string, min: number, extra: Partial<MensajeHilo> = {}) => mio(id, min, { estado: "FALLIDO", error_legible: "No salió.", ...extra });
  const boton = (clave: string) => within(item(clave)).queryByRole("button", { name: "Reintentar" });

  it("solo en un saliente fallido que escribió una persona, de esta conversación y con permiso", async () => {
    await montar(
      fallido("1", 6),
      fallido("2", 5, { autor: { tipo: "bot" } }),
      fallido("3", 4, { autor: { tipo: "persona" } }),
      fallido("4", 3, { conversacion_id: "otra" }),
      mio("5", 2),
    );
    expect(boton("mensaje:1")).not.toBeNull();
    for (const id of ["2", "3", "4", "5"]) expect(boton(`mensaje:${id}`)).toBeNull();
  });

  it("sin permiso para responder no se ofrece", async () => {
    permisosDe = { ...permisos, puede_responder: false };
    await montar(fallido("1", 1));
    expect(boton("mensaje:1")).toBeNull();
  });

  it("doble clic: un solo pedido, con su clave; pasa al más nuevo de la cadena", async () => {
    let resolver: (v: unknown) => void = () => undefined;
    respuestas["mensajes/1/reintentar"] = () => new Promise((ok) => (resolver = ok));
    await montar(fallido("1", 2));
    const b = boton("mensaje:1")!;
    fireEvent.click(b);
    fireEvent.click(b);
    expect(b).toBeDisabled();
    expect(llamadas("mensajes/1/reintentar")).toEqual([["mensajes/1/reintentar", expect.objectContaining({ metodo: "POST", cuerpo: { clave_cliente: expect.stringMatching(/^[0-9a-f-]{36}$/) } })]]);
    items = [fallido("2", 0), fallido("1", 2)];
    await act(async () => resolver({ id: "2", estado: "FALLIDO", fecha: hace(0), autor_usuario_id: "yo" }));
    await waitFor(() => expect(item("mensaje:2")).not.toBeNull());
    expect(boton("mensaje:1")).toBeNull();
    await waitFor(() => expect(boton("mensaje:2")).not.toBeNull());
    expect(aCargo.onCambio).toHaveBeenCalled();
  });

  it("si ya se había reintentado, salta al que ya estaba", async () => {
    respuestas["mensajes/1/reintentar"] = { id: "2", estado: "FALLIDO", fecha: hace(1), autor_usuario_id: "p1" };
    await montar(fallido("1", 5), fallido("2", 1));
    fireEvent.click(boton("mensaje:1")!);
    await waitFor(() => expect(item("mensaje:2")).toHaveFocus());
    expect(boton("mensaje:1")).toBeNull();
    expect(boton("mensaje:2")).not.toBeNull();
    expect(document.querySelectorAll('[data-item="mensaje:2"]')).toHaveLength(1);
  });

  it("si mientras tanto se está escribiendo en otro lado, no le saca el foco", async () => {
    let resolver: (v: unknown) => void = () => undefined;
    respuestas["mensajes/1/reintentar"] = () => new Promise((ok) => (resolver = ok));
    await montar(fallido("1", 5), fallido("2", 1));
    fireEvent.click(boton("mensaje:1")!);
    const campo = document.body.appendChild(document.createElement("textarea"));
    campo.focus();
    await act(async () => resolver({ id: "2", estado: "FALLIDO", fecha: hace(1), autor_usuario_id: "p1" }));
    expect(campo).toHaveFocus();
    campo.remove();
  });

  it("si no se puede reintentar lo dice, quita el botón y relee", async () => {
    respuestas["mensajes/1/reintentar"] = new ErrorBandeja(409, "MENSAJE_NO_REINTENTABLE", "Ese mensaje ya no tiene contenido para mandar.");
    await montar(fallido("1", 1));
    fireEvent.click(boton("mensaje:1")!);
    expect(await within(item("mensaje:1")).findByRole("alert")).toHaveTextContent("Ese mensaje ya no tiene contenido para mandar.");
    expect(boton("mensaje:1")).toBeNull();
    await waitFor(() => expect(llamadas(`conversaciones/${C}/hilo`)).toHaveLength(2));
  });

  it("con otro error se puede volver a probar", async () => {
    respuestas["mensajes/1/reintentar"] = new ErrorBandeja(409, "BOT_RESPONDIENDO", "El bot está respondiendo.");
    await montar(fallido("1", 1));
    fireEvent.click(boton("mensaje:1")!);
    expect(await within(item("mensaje:1")).findByRole("alert")).toHaveTextContent("El bot está respondiendo.");
    expect(boton("mensaje:1")).toBeEnabled();
  });

  it("sin respuesta dice que no se sabe y no ofrece repetirlo; al aclararse entra el nuevo", async () => {
    respuestas["mensajes/1/reintentar"] = new ErrorBandeja(0, null, "");
    await montar(fallido("1", 1));
    const { cuerpo } = await act(async () => {
      fireEvent.click(boton("mensaje:1")!);
      return llamadas("mensajes/1/reintentar")[0][1];
    });
    expect(await within(item("mensaje:1")).findByRole("alert")).toHaveTextContent("No sabemos si salió");
    expect(boton("mensaje:1")).toBeNull();
    respuestas[`conversaciones/${C}/envios/${cuerpo.clave_cliente}/comprobar`] = { estado: "REGISTRADO", mensaje: { id: "2", estado: "ENVIADO", fecha: hace(0), autor_usuario_id: "yo" } };
    await waitFor(() => expect(within(item("mensaje:1")).getByText("Se volvió a enviar")).toBeInTheDocument(), { timeout: 3_000 });
    expect(document.querySelector('[data-item="mensaje:2"]')).toHaveTextContent("Texto 1");
  });
});

/** jsdom no mide: cada ítem ocupa 100 px y la ventana 200. */
function conMedidas() {
  const orden = (el: Element) => [...document.querySelectorAll("[data-item]")].indexOf(el);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return Math.max(0, orden(this)) * 100;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(200);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(() => document.querySelectorAll("[data-item]").length * 100);
}
const caja = () => screen.getByRole("log");
const irA = (y: number) => {
  caja().scrollTop = y;
  fireEvent.scroll(caja());
};
const diez = () => Array.from({ length: 10 }, (_, i) => msj(String(i + 1), 60 - i));

describe("posición", () => {
  beforeEach(conMedidas);

  it("sin nada por leer abre al final; con algo, en el primero sin leer", async () => {
    const { unmount } = await montar(...diez());
    expect(caja().scrollTop).toBe(1000);
    expect(screen.queryByText("Nuevos")).toBeNull();
    unmount();
    leidoHasta = hace(57);
    await montar(...diez());
    expect(screen.getByText("Nuevos")).toBeInTheDocument();
    expect(caja().scrollTop).toBeGreaterThan(300);
    expect(caja().scrollTop).toBeLessThanOrEqual(400);
  });

  it("con algo sin contestar, la última pregunta del cliente queda a la vista aunque el bot haya escrito después y el hilo se achique", async () => {
    pendiente = "5";
    await montar(...diez().map((m) => (Number(m.id) > 5 ? { ...m, direccion: "SALIENTE" as const, autor: { tipo: "bot" as const } } : m)));
    const seVe = (alto: number) => {
      expect(caja().scrollTop).toBeLessThanOrEqual(400);
      expect(caja().scrollTop + alto).toBeGreaterThanOrEqual(500);
    };
    await waitFor(() => seVe(200));
    // Llega el resumen o la sugerencia: al hilo le queda menos.
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(120);
    items = [msj("11", 0, { direccion: "SALIENTE", autor: { tipo: "bot" } }), ...items];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(item("mensaje:11")).not.toBeNull());
    seVe(120);
    // Desde que la persona lo mueve, manda ella.
    fireEvent.wheel(caja());
    irA(100);
    items = [msj("12", 0, { direccion: "SALIENTE", autor: { tipo: "bot" } }), ...items];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(item("mensaje:12")).not.toBeNull());
    expect(caja().scrollTop).toBe(100);
  });

  it("lo que llega mientras leo arriba no mueve nada: aparece «Mensajes nuevos»", async () => {
    await montar(...diez());
    irA(300);
    items = [msj("11", 0), ...items];
    act(() => conversacion.refrescar());
    const b = await screen.findByRole("button", { name: "Mensajes nuevos" });
    expect(caja().scrollTop).toBe(300);
    fireEvent.click(b);
    expect(caja().scrollTop).toBe(1100);
    fireEvent.scroll(caja());
    expect(screen.queryByRole("button", { name: "Mensajes nuevos" })).toBeNull();
  });

  it("si crece lo que hay encima del hilo, lo que leía queda en el mismo lugar de la pantalla", async () => {
    let borde = 60;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, borde));
    await montar(...diez());
    irA(300);
    borde = 200;
    items = [msj("11", 0), ...items];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(item("mensaje:11")).not.toBeNull());
    expect(caja().scrollTop).toBe(440);
  });

  it("si estoy al final, lo nuevo se ve", async () => {
    await montar(...diez());
    irA(800);
    items = [msj("11", 0), ...items];
    act(() => conversacion.refrescar());
    await waitFor(() => expect(item("mensaje:11")).not.toBeNull());
    expect(caja().scrollTop).toBe(1100);
  });

  it("«Cargar anteriores» deja a la vista lo que se estaba leyendo", async () => {
    siguiente = "viejo";
    viejos = Array.from({ length: 5 }, (_, i) => msj(`v${i}`, 200 + i));
    await montar(...diez());
    irA(50);
    await userEvent.click(screen.getByRole("button", { name: "Cargar anteriores" }));
    await waitFor(() => expect(item("mensaje:v0")).not.toBeNull());
    expect(caja().scrollTop).toBe(550);
    expect(screen.queryByRole("button", { name: "Cargar anteriores" })).toBeNull();
  });
});

describe("marcar leída", () => {
  beforeEach(conMedidas);
  const visible = (v: "visible" | "hidden") => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(v);
    fireEvent(document, new Event("visibilitychange"));
  };
  const leidas = () => llamadas(`conversaciones/${C}/leida`).map(([, o]) => o.cuerpo);

  it("con el final a la vista, hasta la fecha del último ítem y una sola vez", async () => {
    leidoHasta = hace(500);
    await montar(...diez().slice(0, 2));
    await waitFor(() => expect(leidas()).toEqual([{ hasta: hace(59) }]));
    await waitFor(() => expect(aCargo.onLeida).toHaveBeenCalled());
    fireEvent.scroll(caja());
    expect(leidas()).toHaveLength(1);
    expect(aCargo.onVisto).toHaveBeenLastCalledWith(hace(59));
  });

  it("no con la pestaña oculta ni leyendo más arriba", async () => {
    leidoHasta = hace(500);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await montar(...diez());
    irA(800);
    expect(leidas()).toEqual([]);
    irA(100);
    visible("visible");
    expect(leidas()).toEqual([]);
    irA(800);
    expect(leidas()).toEqual([{ hasta: hace(51) }]);
  });

  it("si ya estaba leída no manda nada", async () => {
    await montar(...diez());
    expect(leidas()).toEqual([]);
  });
});

describe("estados", () => {
  it("carga, y vacío", async () => {
    await montar();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay mensajes")).toBeInTheDocument();
  });

  it("error con Reintentar", async () => {
    respuestas[`conversaciones/${C}`] = new ErrorBandeja(500, null, "");
    await montar();
    const alerta = await screen.findByRole("alert");
    delete respuestas[`conversaciones/${C}`];
    items = [msj("1", 1)];
    fireEvent.click(within(alerta).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Texto 1")).toBeInTheDocument();
  });

  it("con la sesión vencida lo dice y deja lo que había", async () => {
    await montar(msj("1", 1));
    respuestas[`conversaciones/${C}`] = new ErrorBandeja(401, null, "");
    act(() => conversacion.refrescar());
    expect(await screen.findByText("Tu sesión venció")).toBeInTheDocument();
    expect(screen.getByText("Texto 1")).toBeInTheDocument();
  });
});
