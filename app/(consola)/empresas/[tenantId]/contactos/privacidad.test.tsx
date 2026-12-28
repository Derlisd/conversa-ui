// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { PrivacidadContacto } from "./privacidad";

const mocks = vi.hoisted(() => ({ suprimir: vi.fn(async (): Promise<object> => ({})), nombres: ["Ana", "Beto"] }));
vi.mock("./acciones", () => ({
  suprimirContacto: mocks.suprimir,
  buscarContactos: async () => ({
    datos: { items: mocks.nombres.map((nombre, i) => ({ id: `c${i}`, nombre, telefono_mascara: "***", canal: null, ultimo_mensaje_en: null })), total: 2, pagina: 1, tamanio: 10 },
  }),
}));

afterEach(cleanup);

it("suprimir dice lo que se borra de verdad y pide escribir BORRAR", async () => {
  render(<PrivacidadContacto tenantId="t" />);
  await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
  await userEvent.click((await screen.findAllByRole("button", { name: "Elegir" }))[0]);
  await userEvent.click(screen.getByRole("button", { name: "Suprimir datos" }));
  const d = await screen.findByRole("dialog");
  expect(d).toHaveTextContent("mensajes");
  expect(d).toHaveTextContent("quedan en el sistema de ventas");
  expect(d).toHaveTextContent("No se puede deshacer");
  const campo = within(d).getByRole("textbox", { name: /Para confirmar, escribí BORRAR/ });
  expect(campo).toBeRequired();
  expect(campo).toHaveAttribute("pattern", "BORRAR");
});

const elegirPrimero = async () => {
  render(<PrivacidadContacto tenantId="t" />);
  await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
  await userEvent.click((await screen.findAllByRole("button", { name: "Elegir" }))[0]);
};
const suprimir = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Suprimir datos" }));
  const d = await screen.findByRole("dialog");
  await userEvent.type(within(d).getByRole("textbox"), "BORRAR");
  await userEvent.click(within(d).getByRole("button", { name: "Suprimir" }));
};

it("el error de un contacto no aparece al elegir otro", async () => {
  mocks.suprimir.mockResolvedValueOnce({ error: "No pudimos suprimir." });
  await elegirPrimero();
  await suprimir();
  expect(await screen.findByText("No pudimos suprimir.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await userEvent.click(screen.getByRole("button", { name: "Elegir" }));
  await userEvent.click(screen.getByRole("button", { name: "Suprimir datos" }));
  expect(within(await screen.findByRole("dialog")).queryByText("No pudimos suprimir.")).toBeNull();
});

it("después de suprimir relee la lista y deja de mostrar el nombre", async () => {
  mocks.suprimir.mockImplementationOnce(async () => {
    mocks.nombres = ["Datos borrados", "Beto"];
    return { ok: true, aviso: "Listo." };
  });
  await elegirPrimero();
  await suprimir();
  await userEvent.click(await screen.findByRole("button", { name: "Entendido" }));
  expect(screen.queryByText("Ana")).toBeNull();
  mocks.nombres = ["Ana", "Beto"];
});
