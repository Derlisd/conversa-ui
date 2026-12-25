// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { crearNombres } from "@/lib/bandeja/nombres";
import type { Plantilla, Ventana } from "@/lib/bandeja/tipos";
import { Conversacion } from "./conversacion";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

type Opciones = { cuerpo?: Record<string, unknown> };
const plantilla = (nombre: string, extra: Partial<Plantilla> = {}): Plantilla => ({ nombre, idioma: "es", categoria: "UTILITY", cuerpo: "Hola", variables: 0, solo_cuerpo: true, costo_estimado: null, ...extra });
const PLANTILLAS = [
  plantilla("aviso_entrega", { cuerpo: "Hola {{1}}, tu pedido sale el {{2}}.", variables: 2, costo_estimado: { monto: 0.0113, moneda: "USD" } }),
  plantilla("retomar_charla", { cuerpo: "¿Seguimos con tu consulta?" }),
];
const CERRADA: Ventana = { aplica: true, abierta: false, vence_en: "2026-01-01T00:00:00.000Z" };
const en = (min: number): Ventana => ({ aplica: true, abierta: true, vence_en: new Date(Date.now() + min * 60_000).toISOString() });
const OK = { id: "m1", estado: "ENCOLADO", fecha: "2026-12-01T10:01:00.000Z", autor_usuario_id: "yo" };

let n = 0;
let id = "";
let capacidades = { plantillas: true, adjuntos: true, imagenes_salientes: [], ventana_24h: true };
let delDetalle: Ventana;
let entrante: string;
let lectura: () => unknown;
let envio: (ruta: string, o: Opciones) => unknown;
const props = { nombres: crearNombres(), contexto: { yo: "yo", rol: "ADMIN" as const, soloLectura: false }, onCambio: vi.fn(), onLeida: vi.fn(), onNoDisponible: vi.fn(), onModo: vi.fn(), onVolver: vi.fn(), onIr: vi.fn() };
beforeEach(() => {
  id = `conv${n++}`;
  capacidades = { plantillas: true, adjuntos: true, imagenes_salientes: [], ventana_24h: true };
  delDetalle = CERRADA;
  entrante = "e1";
  lectura = () => ({ plantillas: PLANTILLAS, ventana: delDetalle });
  envio = () => OK;
  props.onCambio.mockReset();
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: Opciones = {}) => {
    const r = await (() => {
      if (ruta.endsWith("/plantillas")) return lectura();
      if (ruta.endsWith("/plantilla") || ruta.endsWith("/mensajes")) return envio(ruta, o);
      if (ruta.endsWith("/hilo"))
        return { items: [{ clase: "mensaje", id: "e1", conversacion_id: id, fecha: "2026-12-01T10:00:00.000Z", direccion: "ENTRANTE", tipo: "TEXTO", texto: "Hola", transcripcion: null, adjunto: null, ubicacion: null, estado: "ENTREGADO", error_legible: null, plantilla: false, autor: { tipo: "cliente" } }], siguiente: null, leido_hasta: null };
      if (ruta.endsWith("/leida")) return undefined;
      if (ruta.endsWith("/notas")) return { clase: "nota", id: "n1", conversacion_id: id, fecha: "2026-12-01T10:02:00.000Z", texto: "x", autor: { tipo: "persona", usuario_id: "yo" }, menciones: [] };
      return {
        id,
        estado: "HUMANO",
        canal: { id: "k", nombre: "Canal", tipo: "WHATSAPP", capacidades },
        contacto: { id: "p", nombre: "Cliente", telefono_e164: null },
        asignado: { usuario_id: "yo", nombre: "Persona uno" },
        ultimo_entrante_id: entrante,
        ventana: delDetalle,
        permisos: { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true },
      };
    })();
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(() => vi.useRealTimers());

const llamadas = (final: string) => mocks.pedir.mock.calls.filter(([r]) => (r as string).endsWith(final));
const cuerpos = (final: string) => llamadas(final).map(([, o]) => (o as Opciones).cuerpo!);
const montar = () => render(<Conversacion key={id} id={id} {...props} />);
const mensaje = () => screen.queryByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });
const elegir = async (nombre: RegExp) => fireEvent.click(await screen.findByRole("button", { name: nombre }));

describe("la ventana", () => {
  it("un canal sin ventana no muestra nada ni pide plantillas", async () => {
    capacidades = { ...capacidades, plantillas: false, ventana_24h: false };
    delDetalle = { aplica: false, abierta: true, vence_en: null };
    montar();
    await waitFor(() => expect(mensaje()).not.toBeNull());
    expect(screen.queryByText(/Ventana/)).toBeNull();
    expect(llamadas("/plantillas")).toHaveLength(0);
  });

  it("abierta dice cuánto queda y deja escribir", async () => {
    delDetalle = en(310.5);
    montar();
    expect(await screen.findByText("Ventana de 24 h: quedan 5 h 10 min")).toBeInTheDocument();
    expect(mensaje()).not.toBeNull();
  });

  it("al vencer pasa sola a plantillas, no deja texto libre y no pierde lo escrito", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    delDetalle = en(2.5);
    montar();
    expect(await screen.findByText("Ventana de 24 h: quedan 2 min")).toBeInTheDocument();
    fireEvent.change(mensaje()!, { target: { value: "Casi listo" } });
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText("Ventana de 24 h: queda 1 min")).toBeInTheDocument();
    // Al llegar a cero se pregunta: la que decide es la API.
    delDetalle = { ...delDetalle, abierta: false };
    await act(() => vi.advanceTimersByTimeAsync(95_000));
    expect(screen.getByText("Ventana cerrada")).toBeInTheDocument();
    expect(mensaje()).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Buscar plantilla" })).toBeInTheDocument();
    expect(screen.getByText("Casi listo")).toBeInTheDocument();
  });

  it("con el reloj de la computadora adelantado se sigue pudiendo escribir: la API dice que está abierta", async () => {
    delDetalle = en(-300);
    montar();
    await waitFor(() => expect(mensaje()).not.toBeNull());
    await waitFor(() => expect(llamadas("/plantillas").length).toBeGreaterThan(1));
    expect(mensaje()).not.toBeNull();
    expect(screen.queryByText("Ventana cerrada")).toBeNull();
  });

  it("VENTANA_CERRADA pasa a plantillas sin borrar el texto; si el cliente escribe, se vuelve a poder", async () => {
    delDetalle = en(300);
    envio = () => new ErrorBandeja(409, "VENTANA_CERRADA", "Hace falta una plantilla.", { vence_en: null });
    montar();
    await waitFor(() => expect(mensaje()).not.toBeNull());
    fireEvent.change(mensaje()!, { target: { value: "Hola" } });
    fireEvent.keyDown(mensaje()!, { key: "Enter" });
    expect(await screen.findByRole("searchbox", { name: "Buscar plantilla" })).toBeInTheDocument();
    expect(mensaje()).toBeNull();
    expect(screen.getByText("Tu mensaje sin enviar")).toBeInTheDocument();
    expect(screen.getByText("Ventana cerrada")).toBeInTheDocument();
    entrante = "e2";
    delDetalle = en(1440);
    fireEvent.click(screen.getByRole("button", { name: "Nota interna" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nota interna" }), { target: { value: "x" } });
    envio = () => OK;
    mocks.pedir.mockClear();
    // Cualquier relectura trae el mensaje nuevo del cliente.
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Nota interna" }), { key: "Enter" });
    await waitFor(() => expect(llamadas("/plantillas")).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Responder" }));
    expect(mensaje()).toHaveValue("Hola");
  });

  it("cerrada y sin plantillas en el canal: hay que esperar al cliente, y queda la nota", async () => {
    capacidades = { ...capacidades, plantillas: false };
    montar();
    expect(await screen.findByText(/hay que esperar a que el cliente vuelva a escribir/i)).toBeInTheDocument();
    expect(mensaje()).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Nota interna" })).toBeEnabled();
  });
});

describe("elegir y mandar una plantilla", () => {
  it("busca por nombre o contenido y dice el costo, nunca 0 si no se sabe", async () => {
    montar();
    const lista = await screen.findByRole("list", { name: "Plantillas" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
    expect(within(lista).getAllByRole("listitem")[0]).toHaveTextContent("Costo estimado: US$ 0,01");
    expect(within(lista).getAllByRole("listitem")[1]).toHaveTextContent("Costo no disponible");
    const buscador = screen.getByRole("searchbox", { name: "Buscar plantilla" });
    fireEvent.change(buscador, { target: { value: "consúlta" } });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1);
    expect(lista).toHaveTextContent("retomar_charla");
    fireEvent.change(buscador, { target: { value: "nada de eso" } });
    expect(screen.getByText("Ninguna plantilla coincide")).toBeInTheDocument();
  });

  it("los datos son obligatorios, la vista previa los muestra, y sale lo que se ve", async () => {
    montar();
    await elegir(/aviso_entrega/);
    const enviar = screen.getByRole("button", { name: "Enviar plantilla" });
    fireEvent.change(screen.getByRole("textbox", { name: /Dato 1/ }), { target: { value: "Persona uno" } });
    expect(enviar).toBeDisabled();
    expect(screen.getByTestId("vista-previa")).toHaveTextContent("Hola Persona uno, tu pedido sale el {{2}}.");
    fireEvent.change(screen.getByRole("textbox", { name: /Dato 2/ }), { target: { value: "  lunes " } });
    fireEvent.click(enviar);
    fireEvent.click(enviar);
    await waitFor(() => expect(props.onCambio).toHaveBeenCalled());
    expect(cuerpos("/plantilla")).toEqual([
      { nombre: "aviso_entrega", idioma: "es", variables: ["Persona uno", "lunes"], clave_cliente: expect.stringMatching(/^[0-9a-f-]{36}$/), visto_hasta: "2026-12-01T10:00:00.000Z" },
    ]);
    expect(screen.getByRole("log")).toHaveTextContent("Hola Persona uno, tu pedido sale el lunes.");
    expect(await screen.findByRole("list", { name: "Plantillas" })).toBeInTheDocument();
  });

  it("si falla quedan los datos y el reintento usa la misma clave; al cambiarlos, otra", async () => {
    envio = () => new ErrorBandeja(409, "BOT_RESPONDIENDO", "");
    montar();
    await elegir(/aviso_entrega/);
    const campo = (i: number) => screen.getByRole("textbox", { name: new RegExp(`Dato ${i}`) });
    fireEvent.change(campo(1), { target: { value: "Uno" } });
    fireEvent.change(campo(2), { target: { value: "lunes" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar plantilla" }));
    await screen.findByRole("alert");
    expect(campo(2)).toHaveValue("lunes");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(cuerpos("/plantilla")).toHaveLength(2));
    await screen.findByRole("alert");
    fireEvent.change(campo(2), { target: { value: "martes" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar plantilla" }));
    await screen.findByRole("alert");
    const claves = cuerpos("/plantilla").map((c) => c.clave_cliente);
    expect(claves[1]).toBe(claves[0]);
    expect(claves[2]).not.toBe(claves[0]);
  });

  it("OTRO_RESPONDIO ofrece «Enviar igual»", async () => {
    envio = (_, o) => (o.cuerpo!.confirmar ? OK : new ErrorBandeja(409, "OTRO_RESPONDIO", "", { autor_nombre: "Persona dos", hace_s: 5 }));
    montar();
    await elegir(/retomar_charla/);
    fireEvent.click(screen.getByRole("button", { name: "Enviar plantilla" }));
    fireEvent.click(await screen.findByRole("button", { name: "Enviar igual" }));
    await waitFor(() => expect(props.onCambio).toHaveBeenCalled());
    expect(cuerpos("/plantilla")[1]).toEqual({ ...cuerpos("/plantilla")[0], confirmar: true });
  });

  it("carga, error con Reintentar, y sin plantillas", async () => {
    let fallar!: (e: unknown) => void;
    lectura = () => new Promise((ok) => (fallar = ok));
    montar();
    expect(await screen.findByRole("status", { name: "Cargando plantillas" })).toBeInTheDocument();
    await act(async () => fallar(new ErrorBandeja(502, null, "")));
    expect(screen.getByText("No pudimos traer las plantillas")).toBeInTheDocument();
    lectura = () => ({ plantillas: [], ventana: CERRADA });
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("No hay plantillas para mandar")).toBeInTheDocument();
  });
});
