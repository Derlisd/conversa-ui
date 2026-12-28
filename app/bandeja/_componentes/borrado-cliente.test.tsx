// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { useBorrado } from "@/lib/bandeja/borrado";
import { BorradoDeCliente } from "./borrado-cliente";

const mocks = vi.hoisted(() => ({ pedir: vi.fn(), borrado: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const CODIGO = "0123456789abcdef0123456789abcdef";
const pedido = (x: object = {}) => ({ id: "p1", codigo: CODIGO, origen: "CHAT", estado: "PENDIENTE", recibido_en: "2026-12-01T15:00:00.000Z", falta: [], chatwoot_apagado: false, ...x });
let leido: object;
let alMandar: () => unknown;
beforeEach(() => {
  leido = { borrado_en: null, pedido: null, alcance: { conversaciones: 1, mensajes: 4, archivos: 1 } };
  alMandar = () => ({});
  mocks.borrado.mockReset();
  mocks.pedir.mockReset().mockImplementation(async (_: string, o: { metodo?: string } = {}) => {
    const r = o.metodo === "POST" ? alMandar() : leido;
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(cleanup);

function Con({ agente = false }: { agente?: boolean }) {
  const borrado = useBorrado("c1", agente ? undefined : "k1", null, mocks.borrado);
  return <BorradoDeCliente borrado={borrado} nombre="Ana" />;
}

describe("el borrado en el panel del cliente", () => {
  it("con un pedido abierto lo avisa, con su código y las dos salidas", async () => {
    leido = { borrado_en: null, pedido: pedido(), alcance: null };
    render(<Con />);
    expect(await screen.findByText("Pidió que se borren sus datos")).toBeInTheDocument();
    expect(screen.getByText(CODIGO)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar y borrar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
    expect(mocks.pedir).toHaveBeenCalledWith("borrado/contactos/k1", expect.objectContaining({ propia: true }));
  });

  it("sin pedido ofrece borrar, diciendo cuánto, y pide escribir BORRAR", async () => {
    render(<Con />);
    await userEvent.click(await screen.findByRole("button", { name: "Borrar los datos de esta persona" }));
    const d = await screen.findByRole("dialog");
    expect(d).toHaveTextContent("1 conversación, 4 mensajes y 1 archivo");
    expect(d).toHaveTextContent("quedan en el sistema de ventas");
    await userEvent.type(within(d).getByRole("textbox"), "BORRAR");
    await userEvent.click(within(d).getByRole("button", { name: "Borrar los datos" }));
    expect(mocks.pedir).toHaveBeenCalledWith("borrado/contactos/k1", { metodo: "POST", cuerpo: { confirmacion: "BORRAR" }, propia: true });
    await waitFor(() => expect(mocks.borrado).toHaveBeenCalled());
  });

  it("con una pestaña vieja, confirmar va por el pedido: si ya lo rechazaron, lo dice, refresca y no borra", async () => {
    leido = { borrado_en: null, pedido: pedido(), alcance: null };
    alMandar = () => {
      leido = { borrado_en: null, pedido: null, alcance: null };
      return new ErrorBandeja(409, "PEDIDO_YA_RESUELTO", "", { estado: "RECHAZADA" });
    };
    render(<Con />);
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar y borrar" }));
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByRole("textbox"), "BORRAR");
    await userEvent.click(within(d).getByRole("button", { name: "Borrar los datos" }));
    expect(await within(d).findByText(/ya lo resolvió.*no se borró/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Pidió que se borren sus datos")).toBeNull());
    expect(within(d).getByRole("button", { name: "Borrar los datos" })).toBeDisabled();
    expect(mocks.pedir.mock.calls.filter(([, o]) => o.metodo === "POST")).toEqual([["borrado/pedidos/p1/confirmar", { metodo: "POST", cuerpo: { confirmacion: "BORRAR" }, propia: true }]]);
    expect(mocks.borrado).not.toHaveBeenCalled();
  });

  it("rechazar manda el motivo y, si no se le pudo avisar, lo dice", async () => {
    leido = { borrado_en: null, pedido: pedido(), alcance: null };
    alMandar = () => ({ aviso_enviado: false });
    render(<Con />);
    await userEvent.click(await screen.findByRole("button", { name: "Rechazar" }));
    const d = await screen.findByRole("dialog");
    expect(d).toHaveTextContent("La persona puede ver el motivo general en la página de su pedido");
    await userEvent.click(within(d).getByRole("radio", { name: "Otro motivo" }));
    await userEvent.click(within(d).getByRole("button", { name: "Rechazar el pedido" }));
    expect(mocks.pedir).toHaveBeenCalledWith("borrado/pedidos/p1/rechazar", { metodo: "POST", cuerpo: { motivo: "OTRO" }, propia: true });
    expect(await screen.findByText(/no pudimos avisarle/)).toBeInTheDocument();
    expect(mocks.borrado).not.toHaveBeenCalled();
  });

  it("si otra persona se adelantó, se dice en el diálogo", async () => {
    alMandar = () => new ErrorBandeja(409, "PEDIDO_YA_RESUELTO", "");
    render(<Con />);
    await userEvent.click(await screen.findByRole("button", { name: "Borrar los datos de esta persona" }));
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByRole("textbox"), "BORRAR");
    await userEvent.click(within(d).getByRole("button", { name: "Borrar los datos" }));
    expect(await within(d).findByText(/ya lo resolvió/)).toBeInTheDocument();
  });

  it("mientras se borra dice qué falta, sin acciones", async () => {
    leido = { borrado_en: "2026-12-02T10:00:00.000Z", pedido: pedido({ estado: "EN_PROCESO", falta: ["chatwoot"] }), alcance: null };
    render(<Con />);
    expect(await screen.findByText("Falta borrar la copia en Chatwoot. Se reintenta solo.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Borrar los datos|Confirmar|Rechazar/ })).toBeNull();
  });

  it("sin contacto (un AGENTE) no pregunta ni muestra nada", () => {
    const { container } = render(<Con agente />);
    expect(container).toBeEmptyDOMElement();
  });

  it("si no se pudo leer, ofrece reintentar", async () => {
    leido = new ErrorBandeja(502, null, "") as unknown as object;
    render(<Con />);
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });
});
