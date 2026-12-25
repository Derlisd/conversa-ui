// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { crearNombres } from "@/lib/bandeja/nombres";
import { Conversacion } from "./conversacion";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const permisos = { puede_tomar: true, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = (id: string, extra: object = {}) => ({
  id,
  estado: "HUMANO",
  canal: { id: "k", nombre: "Canal uno", tipo: "WEBHOOK", capacidades: { plantillas: false, adjuntos: true, imagenes_salientes: ["image/png"], ventana_24h: false } },
  contacto: { id: "p", nombre: `Cliente ${id}`, telefono_e164: null },
  asignado: { usuario_id: "yo", nombre: "Persona uno" },
  ultimo_entrante_id: null,
  ventana: { aplica: false, abierta: true, vence_en: null },
  permisos,
  ...extra,
});
const mensaje = (id: string, conversacion_id: string, texto: string) => ({
  clase: "mensaje", id, conversacion_id, fecha: "2026-12-01T10:00:00.000Z", direccion: "ENTRANTE", tipo: "TEXTO", texto, transcripcion: null, adjunto: null, ubicacion: null, estado: "ENTREGADO", error_legible: null, plantilla: false, autor: { tipo: "cliente" },
});

const props = { nombres: crearNombres(), contexto: { yo: "yo", rol: "ADMIN" as const, soloLectura: false }, onCambio: vi.fn(), onLeida: vi.fn(), onNoDisponible: vi.fn(), onModo: vi.fn(), onVolver: vi.fn(), onIr: vi.fn() };
let responder: (ruta: string) => unknown;
beforeEach(() => {
  Object.values(props).forEach((p) => typeof p === "function" && "mockClear" in p && p.mockClear());
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => responder(ruta));
});

describe("Conversacion", () => {
  it("dice con quién, por qué canal y quién la atiende", async () => {
    responder = (r) => (r.endsWith("/hilo") ? { items: [], siguiente: null, leido_hasta: null } : detalle("a"));
    render(<Conversacion key="a" id="a" {...props} />);
    expect(await screen.findByRole("heading", { level: 2, name: "Cliente a" })).toBeInTheDocument();
    expect(screen.getByText("Canal uno · La atendés vos")).toBeInTheDocument();
  });

  it("la respuesta de la anterior que llega tarde nunca se pinta en la nueva", async () => {
    const tarde: ((v: unknown) => void)[] = [];
    responder = (r) => {
      if (r.startsWith("conversaciones/a")) return new Promise((ok) => tarde.push(() => ok(r.endsWith("/hilo") ? { items: [mensaje("1", "a", "Secreto de a")], siguiente: null, leido_hasta: null } : detalle("a"))));
      return r.endsWith("/hilo") ? { items: [mensaje("2", "b", "Hola de b")], siguiente: null, leido_hasta: null } : detalle("b");
    };
    const { rerender } = render(<Conversacion key="a" id="a" {...props} />);
    rerender(<Conversacion key="b" id="b" {...props} />);
    expect(await screen.findByText("Hola de b")).toBeInTheDocument();
    await act(async () => tarde.forEach((f) => f(undefined)));
    expect(screen.queryByText("Secreto de a")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Cliente b");
  });

  it("si ya no está disponible lo dice y avisa para quitarla de la lista", async () => {
    responder = () => {
      throw new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
    };
    render(<Conversacion key="a" id="a" {...props} />);
    expect(await screen.findByText("Ya no tenés acceso a esta conversación")).toBeInTheDocument();
    expect(props.onNoDisponible).toHaveBeenCalledWith("a");
  });

  it("si la bandeja cambió de modo, lo decide de nuevo el servidor", async () => {
    responder = () => {
      throw new ErrorBandeja(409, "BANDEJA_EN_MODO_CHATWOOT", "");
    };
    render(<Conversacion key="a" id="a" {...props} />);
    await waitFor(() => expect(props.onModo).toHaveBeenCalled());
  });

  const vacio = { items: [], siguiente: null, leido_hasta: null };
  const redactar = (texto: string) => {
    const area = screen.getByRole("textbox", { name: "Mensaje para el cliente" });
    fireEvent.change(area, { target: { value: texto } });
    fireEvent.keyDown(area, { key: "Enter" });
  };

  it("lo que se manda se ve ya como «Enviando» y queda con el estado de la API", async () => {
    let listo!: (v: unknown) => void;
    let hilo: object = vacio;
    responder = (r) => (r.endsWith("/mensajes") ? new Promise((ok) => (listo = ok)) : r.endsWith("/hilo") ? hilo : detalle("a2"));
    render(<Conversacion key="a2" id="a2" {...props} />);
    await screen.findByRole("textbox");
    redactar("Hola, ya sale");
    expect(screen.getByRole("log")).toHaveTextContent("Hola, ya sale");
    expect(screen.getByRole("log")).toHaveTextContent("Enviando");
    // Falló en la API: es un 200 y se ve en el hilo.
    const m = { ...mensaje("m9", "a2", "Hola, ya sale"), direccion: "SALIENTE", autor: { tipo: "persona", usuario_id: "yo", nombre: "Persona uno" } };
    hilo = { ...vacio, items: [{ ...m, estado: "FALLIDO", error_legible: "El canal no está autenticado." }] };
    await act(async () => listo({ id: "m9", estado: "FALLIDO", fecha: m.fecha, autor_usuario_id: "yo" }));
    expect(screen.getAllByText("Hola, ya sale")).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Falló: El canal no está autenticado."));
    expect(props.onCambio).toHaveBeenCalled();
  });

  it("si se cambia de conversación con el envío en vuelo, no aparece en la otra", async () => {
    let listo!: (v: unknown) => void;
    responder = (r) => (r.endsWith("/mensajes") ? new Promise((ok) => (listo = ok)) : r.endsWith("/hilo") ? vacio : detalle(r.includes("b3") ? "b3" : "a3"));
    const { rerender } = render(<Conversacion key="a3" id="a3" {...props} />);
    await screen.findByRole("textbox");
    redactar("Solo para a3");
    rerender(<Conversacion key="b3" id="b3" {...props} />);
    await screen.findByRole("textbox");
    expect(screen.queryByText("Solo para a3")).toBeNull();
    await act(async () => listo({ id: "m1", estado: "ENCOLADO", fecha: new Date().toISOString(), autor_usuario_id: "yo" }));
    expect(screen.queryByText("Solo para a3")).toBeNull();
    expect(props.onCambio).toHaveBeenCalled();
  });

  it("un rechazo relee la conversación: si la tomó otra persona, ya no se puede responder", async () => {
    let otra = false;
    responder = (r) => {
      if (r.endsWith("/mensajes")) {
        otra = true;
        throw new ErrorBandeja(403, "ASIGNADA_A_OTRA", "La conversación la atiende otra persona.");
      }
      return r.endsWith("/hilo") ? vacio : detalle("a4", otra ? { asignado: { usuario_id: "p2", nombre: "Persona dos" }, permisos: { ...permisos, puede_responder: false } } : {});
    };
    render(<Conversacion key="a4" id="a4" {...props} />);
    await screen.findByRole("textbox");
    redactar("Hola");
    expect(await screen.findByText(/La atiende Persona dos: podés dejarle una nota/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("La conversación la atiende otra persona.");
    expect(screen.getByRole("textbox", { name: "Nota interna" })).toHaveValue("");
  });

  it("en solo lectura no hay redactor", async () => {
    responder = (r) => (r.endsWith("/hilo") ? vacio : detalle("a5"));
    render(<Conversacion key="a5" id="a5" {...props} contexto={{ ...props.contexto, soloLectura: true }} />);
    expect(await screen.findByText("Todavía no hay mensajes")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
