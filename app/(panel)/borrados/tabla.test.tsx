// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIG_BORRADOS, type Pedido } from "@/lib/borrado";
import { leerConsulta } from "@/lib/listado";
import { ProveedorPersona } from "../persona";
import { TablaBorrados } from "./tabla";

const mocks = vi.hoisted(() => ({ confirmar: vi.fn(), rechazar: vi.fn(), alcance: vi.fn(), push: vi.fn() }));
vi.mock("./acciones", () => ({ confirmarBorradoAction: mocks.confirmar, rechazarBorradoAction: mocks.rechazar, verAlcanceAction: mocks.alcance }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn() }) }));

const CODIGO = "0123456789abcdef0123456789abcdef";
const pedido = (x: Partial<Pedido> = {}): Pedido => ({
  id: "p1",
  codigo: CODIGO,
  origen: "CHAT",
  estado: "PENDIENTE",
  recibido_en: "2026-12-01T15:00:00.000Z",
  resuelto_en: null,
  resuelto_por: null,
  completado_en: null,
  motivo_rechazo: null,
  falta: [],
  chatwoot_apagado: false,
  conversacion_id: "c1",
  canal: "WHATSAPP",
  contacto: { id: "k1", nombre: "Ana", telefono: "+000000000", correo: null, usuario_red: null },
  ...x,
});
const montar = (filas: Pedido[], query: Record<string, string> = {}) =>
  render(
    <ProveedorPersona persona="e:u">
      <TablaBorrados filas={filas} total={filas.length} consulta={leerConsulta(query, CONFIG_BORRADOS)} />
    </ProveedorPersona>,
  );
/** La tabla dibuja además tarjetas para el teléfono: se mira una de las dos. */
const tabla = () => within(screen.getByRole("table"));
const elegir = async (accion: string) => {
  await userEvent.click(tabla().getByRole("button", { name: /Acciones/ }));
  await userEvent.click(await screen.findByRole("menuitem", { name: accion }));
};

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.alcance.mockResolvedValue({ alcance: { conversaciones: 1, mensajes: 3, archivos: 0 } });
  mocks.confirmar.mockResolvedValue({ hecho: "Confirmado." });
  mocks.rechazar.mockResolvedValue({ hecho: "Rechazado." });
});

describe("la lista de pedidos de borrado", () => {
  it("muestra persona, origen, estado y el código", () => {
    montar([pedido()]);
    expect(tabla().getByText("Ana")).toBeInTheDocument();
    expect(tabla().getByText(/Lo pidió por el chat/)).toBeInTheDocument();
    expect(tabla().getByText("Esperando tu decisión")).toBeInTheDocument();
    expect(tabla().getByText(CODIGO)).toBeInTheDocument();
  });
  it("lo borrado dice «Datos borrados» y lo que falta en palabras", () => {
    montar([pedido({ estado: "EN_PROCESO", contacto: null, falta: ["novasis"], resuelto_en: "2026-12-02T15:00:00.000Z", resuelto_por: "Luz" })]);
    expect(tabla().getByText("Datos borrados")).toBeInTheDocument();
    expect(tabla().getByText("Falta borrar la copia en Novasis. Se reintenta solo.")).toBeInTheDocument();
    expect(tabla().getByText(/Confirmado el .* por Luz/)).toBeInTheDocument();
  });
  it("lo rechazado dice el motivo", () => {
    montar([pedido({ estado: "RECHAZADA", resuelto_en: "2026-12-02T15:00:00.000Z", motivo_rechazo: { clave: "OTRO", texto: "Otro motivo" } })]);
    expect(tabla().getByText("Motivo: Otro motivo")).toBeInTheDocument();
  });
  it("confirmar dice qué se borra y qué no, y pide escribir BORRAR", async () => {
    montar([pedido()]);
    await elegir("Confirmar y borrar");
    const d = await screen.findByRole("dialog");
    expect(d).toHaveTextContent("quedan en el sistema de ventas");
    expect(d).toHaveTextContent("No se puede deshacer");
    await waitFor(() => expect(d).toHaveTextContent("1 conversación, 3 mensajes y 0 archivos"));
    const boton = within(d).getByRole("button", { name: "Borrar los datos" });
    expect(boton).toBeDisabled();
    await userEvent.type(within(d).getByRole("textbox"), "BORRAR");
    await userEvent.click(boton);
    expect(mocks.confirmar).toHaveBeenCalledWith("e:u", "p1");
    expect(await screen.findByText("Confirmado.")).toBeInTheDocument();
  });
  it("rechazar pide elegir un motivo de la lista", async () => {
    montar([pedido()]);
    await elegir("Rechazar");
    const d = await screen.findByRole("dialog");
    const boton = within(d).getByRole("button", { name: "Rechazar el pedido" });
    expect(boton).toBeDisabled();
    await userEvent.click(within(d).getByRole("radio", { name: "Otro motivo" }));
    await userEvent.click(boton);
    expect(mocks.rechazar).toHaveBeenCalledWith("e:u", "p1", "OTRO");
  });
  it("un pedido ya resuelto no ofrece confirmar ni rechazar", async () => {
    montar([pedido({ estado: "COMPLETA", contacto: null })]);
    await userEvent.click(tabla().getByRole("button", { name: /Acciones/ }));
    expect(screen.queryByRole("menuitem", { name: "Confirmar y borrar" })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: "Ver la conversación" }));
    expect(mocks.push).toHaveBeenCalledWith("/bandeja?c=c1");
  });
  it("vacía: explica cuándo aparecen; con filtros, ofrece limpiarlos", () => {
    const { unmount } = montar([]);
    expect(screen.getByText("Todavía no hay pedidos de borrado.")).toBeInTheDocument();
    unmount();
    montar([], { estado: "PENDIENTE" });
    expect(screen.getByRole("button", { name: "Limpiar búsqueda y filtros" })).toBeInTheDocument();
  });
});
