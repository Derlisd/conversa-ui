// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { BorradoBandeja } from "@/lib/bandeja/borrado";
import { usePanel } from "@/lib/bandeja/panel";
import type { DetalleConversacion, TarjetaLeida } from "@/lib/bandeja/tipos";
import { PanelCliente } from "./panel-cliente";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const detalle = (id: string, extra: object = {}) =>
  ({
    id,
    estado: "HUMANO",
    contacto: { id: "p", nombre: `Cliente ${id}`, telefono_e164: "+000000000" },
    etiquetas: [{ id: "e", nombre: "Mayorista", color: "#000" }],
    resultado_cierre: { id: "r", nombre: "Vendido" },
    permisos: { puede_escribir: true },
    ...extra,
  }) as unknown as DetalleConversacion;

const carrito: TarjetaLeida = { tipo: "carrito", datos: { items: [{ id: "a", cantidad: 2, nombre: "Producto uno" }], total: "1000", moneda: "PYG" } };
const seguimientos: TarjetaLeida = { tipo: "seguimientos", datos: { seguimientos: [{ id: "s1", motivo: "CARRITO", proximo_en: "2026-12-25T12:00:00.000Z" }] } };
const descuento: TarjetaLeida = { tipo: "descuento", datos: { estado: "PENDIENTE", porcentaje: 5, vence_en: null } };

let tarjetas: TarjetaLeida[];
let responder: (ruta: string, o: { consulta?: URLSearchParams; metodo?: string }) => unknown;
beforeEach(() => {
  tarjetas = [descuento, carrito, seguimientos];
  responder = () => ({ tarjetas });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: object = {}) => {
    const r = await responder(ruta, o);
    if (r instanceof Error) throw r;
    return r;
  });
});

function Panel({ id, d, soloLectura = false, veces = 1 }: { id: string; d?: DetalleConversacion | null; soloLectura?: boolean; veces?: number }) {
  const panel = usePanel(id);
  const vista = <PanelCliente key={id} detalle={d === undefined ? detalle(id) : d} soloLectura={soloLectura} panel={panel} />;
  return (
    <>
      {vista}
      {veces > 1 && vista}
    </>
  );
}
const lecturas = () => mocks.pedir.mock.calls.filter(([r]) => r.endsWith("/panel"));
const titulos = () => screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);

describe("PanelCliente", () => {
  it.each([
    ["INSTAGRAM", "Instagram"],
    ["MESSENGER", "Messenger"],
  ])("en %s, sin teléfono, muestra el usuario y explica qué no se puede", (tipo, nombre) => {
    render(<Panel id="c9" d={detalle("c9", { contacto: { id: "p", nombre: null, telefono_e164: null, usuario_red: "ana.py" }, canal: { tipo } })} />);
    expect(screen.getByRole("heading", { level: 2, name: `Cliente de ${nombre}` })).toBeInTheDocument();
    expect(screen.getByText("@ana.py")).toBeInTheDocument();
    expect(screen.getByText(`${nombre} no da el teléfono: no se puede llamar ni buscar al cliente por su número.`)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("en WhatsApp no agrega ninguna explicación", () => {
    render(<Panel id="c8" d={detalle("c8", { canal: { tipo: "WHATSAPP" } })} />);
    expect(screen.queryByText(/no da el teléfono/)).toBeNull();
  });

  it("cabecera con nombre, teléfono completo, etiquetas y resultado", async () => {
    render(<Panel id="c1" />);
    expect(screen.getByRole("heading", { level: 2, name: "Cliente c1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+000000000" })).toHaveAttribute("href", "tel:+000000000");
    expect(screen.getByText("Mayorista")).toBeInTheDocument();
    expect(screen.getByText("Cerrada como: Vendido")).toBeInTheDocument();
    await screen.findByRole("heading", { level: 3, name: "Descuento" });
  });

  it("respeta el orden recibido, con estado y total", async () => {
    render(<Panel id="c1" />);
    await waitFor(() => expect(titulos()).toEqual(["Descuento", "Carrito activo", "Seguimientos programados"]));
    expect(screen.getByText("Esperando aprobación")).toBeInTheDocument();
    expect(screen.getByText(/Gs.*1\.000/)).toBeInTheDocument();
  });

  it("carga, error con Reintentar y sin tarjetas", async () => {
    let veces = 0;
    responder = () => (veces++ ? { tarjetas: [] } : new ErrorBandeja(0, null, ""));
    render(<Panel id="c1" />);
    expect(screen.getByRole("status", { name: "Cargando datos del cliente" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Todavía no hay más datos")).toBeInTheDocument();
  });

  it("montado dos veces pide una sola", async () => {
    render(<Panel id="c1" veces={2} />);
    await waitFor(() => expect(titulos()).toHaveLength(6));
    expect(lecturas()).toHaveLength(1);
  });

  it("no se relee cuando cambia el detalle, y «Actualizar» pide actualizar=1", async () => {
    const vista = render(<Panel id="c1" />);
    await screen.findByRole("heading", { level: 3, name: "Descuento" });
    vista.rerender(<Panel id="c1" d={detalle("c1", { ultimo_entrante_id: "otro" })} />);
    expect(lecturas()).toHaveLength(1);
    expect(lecturas()[0][1].consulta).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(lecturas()).toHaveLength(2));
    expect(lecturas()[1][1].consulta.get("actualizar")).toBe("1");
  });

  it("la que no está disponible lo dice y ofrece Reintentar solo ahí", async () => {
    tarjetas = [{ tipo: "pedidos", error: "NO_DISPONIBLE" }, carrito];
    render(<Panel id="c1" />);
    const pedidos = within(await screen.findByRole("region", { name: "Pedidos" }));
    expect(pedidos.getByText("No disponible ahora")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reintentar" })).toHaveLength(1);
    tarjetas = [carrito];
    fireEvent.click(pedidos.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(titulos()).toEqual(["Carrito activo"]));
  });

  it("cancelar un seguimiento pide confirmación y recarga", async () => {
    render(<Panel id="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar el seguimiento: Carrito sin terminar" }));
    expect(mocks.pedir).toHaveBeenCalledTimes(1);
    const dialogo = within(screen.getByRole("dialog"));
    tarjetas = [carrito];
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar seguimiento" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.pedir.mock.calls[1]).toEqual(["conversaciones/c1/seguimientos/s1/cancelar", { metodo: "POST" }]);
    await waitFor(() => expect(titulos()).toEqual(["Carrito activo"]));
  });

  it("si la cancelación falla lo dice en el diálogo", async () => {
    responder = (r) => (r.endsWith("/cancelar") ? new ErrorBandeja(404, "SEGUIMIENTO_NO_ENCONTRADO", "El seguimiento no existe.") : { tarjetas });
    render(<Panel id="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Cancelar el seguimiento/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar seguimiento" }));
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("El seguimiento no existe."));
  });

  it("sin permiso de escritura o en solo lectura no se puede cancelar", async () => {
    render(<Panel id="c1" soloLectura />);
    await screen.findByRole("heading", { level: 3, name: "Seguimientos programados" });
    expect(screen.queryByRole("button", { name: /Cancelar el seguimiento/ })).toBeNull();
  });

  it("al volver a una conversación no repite el «actualizar»", async () => {
    const vista = render(<Panel id="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(lecturas()).toHaveLength(2));
    vista.rerender(<Panel id="c2" />);
    await waitFor(() => expect(lecturas()).toHaveLength(3));
    vista.rerender(<Panel id="c1" />);
    await waitFor(() => expect(lecturas()).toHaveLength(4));
    expect(lecturas()[3][1].consulta).toBeUndefined();
  });

  it("al cerrar la confirmación el foco vuelve a «Cancelar», y si la línea ya no está, al encabezado", async () => {
    render(
      <>
        <div data-conversacion="c1">
          <h2 tabIndex={-1}>Conversación</h2>
        </div>
        <Panel id="c1" />
      </>,
    );
    const boton = await screen.findByRole("button", { name: /Cancelar el seguimiento/ });
    boton.focus();
    fireEvent.click(boton);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Volver" }));
    await waitFor(() => expect(boton).toHaveFocus());
    fireEvent.click(boton);
    tarjetas = [carrito];
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar seguimiento" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Conversación" })).toHaveFocus());
  });

  it("al cambiar de conversación corta el pedido y la respuesta vieja no se pinta", async () => {
    let tarde!: (v: unknown) => void;
    let senal: AbortSignal | undefined;
    responder = (r, o) => {
      if (!r.includes("/c1/")) return { tarjetas: [descuento] };
      senal = (o as { signal?: AbortSignal }).signal;
      return new Promise((ok) => (tarde = ok));
    };
    const vista = render(<Panel id="c1" />);
    vista.rerender(<Panel id="c2" />);
    await screen.findByRole("heading", { level: 3, name: "Descuento" });
    expect(senal?.aborted).toBe(true);
    await act(async () => tarde({ tarjetas: [carrito] }));
    expect(titulos()).toEqual(["Descuento"]);
  });

  it("los enlaces externos se abren aparte", async () => {
    tarjetas = [{ tipo: "cliente", datos: { marketing: null, erp: null, ficha_url: "https://ejemplo.com/f" } }];
    render(<Panel id="c1" />);
    const enlace = await screen.findByRole("link", { name: "Abrir la ficha completa" });
    expect(enlace).toHaveAttribute("rel", "noopener noreferrer");
    expect(enlace).toHaveAttribute("target", "_blank");
  });
});

describe("el panel de una persona borrada", () => {
  it("dice «Datos borrados» y no explica teléfonos", () => {
    render(<Panel id="c7" d={detalle("c7", { estado: "CERRADA", contacto: { id: "p", nombre: null, telefono_e164: null }, canal: { tipo: "INSTAGRAM" }, ultimo_mensaje: { borrado: true } })} />);
    expect(screen.getByRole("heading", { level: 2, name: "Datos borrados" })).toBeInTheDocument();
    expect(screen.queryByText(/no da el teléfono/)).toBeNull();
  });
});

describe("PanelCliente y el borrado", () => {
  const borrado = (extra: object) => ({ contactoId: "p", datos: { borrado_en: null, pedido: null, alcance: null }, error: null, aviso: null, recargar: vi.fn(), hecho: vi.fn(), ...extra }) as unknown as BorradoBandeja;
  const pedido = { id: "p1", codigo: "c", origen: "CHAT", estado: "PENDIENTE", recibido_en: "2026-12-01T15:00:00.000Z", falta: [], chatwoot_apagado: false };
  function Con({ b }: { b: BorradoBandeja }) {
    return <PanelCliente detalle={detalle("c1")} soloLectura={false} panel={usePanel("c1")} borrado={b} />;
  }

  it("si el pedido deja de estar con el diálogo abierto, el diálogo sigue ahí", async () => {
    const { rerender } = render(<Con b={borrado({ datos: { borrado_en: null, pedido, alcance: null } })} />);
    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    const d = await screen.findByRole("dialog");
    rerender(<Con b={borrado({})} />);
    expect(screen.getByRole("dialog")).toBe(d);
  });

  it("con contacto.borrado en false no lo da por borrado aunque lo parezca", () => {
    const d = detalle("c1", { estado: "CERRADA", contacto: { id: "p", nombre: null, telefono_e164: null, borrado: false }, ultimo_mensaje: { borrado: true }, canal: { tipo: "WHATSAPP" } });
    render(<Panel id="c1" d={d} />);
    expect(screen.queryByRole("heading", { level: 2, name: "Datos borrados" })).toBeNull();
  });
});
