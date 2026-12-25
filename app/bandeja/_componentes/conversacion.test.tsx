// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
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

const props = { nombres: crearNombres(), contexto: { yo: "yo", rol: "ADMIN" as const, soloLectura: false }, onCambio: vi.fn(), onLeida: vi.fn(), onNoDisponible: vi.fn(), onModo: vi.fn(), onVolver: vi.fn() };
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
});
