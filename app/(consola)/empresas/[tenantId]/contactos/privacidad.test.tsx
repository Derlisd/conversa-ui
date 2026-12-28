// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PrivacidadContacto } from "./privacidad";

const mocks = vi.hoisted(() => ({ suprimir: vi.fn(async (): Promise<object> => ({})) }));
vi.mock("./acciones", () => ({
  suprimirContacto: mocks.suprimir,
  buscarContactos: async () => ({ datos: { items: [{ id: "c", nombre: "Ana", telefono_mascara: "***", canal: null, ultimo_mensaje_en: null }], total: 1, pagina: 1, tamanio: 10 } }),
}));

it("suprimir dice lo que se borra de verdad y pide escribir BORRAR", async () => {
  render(<PrivacidadContacto tenantId="t" />);
  await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
  await userEvent.click(await screen.findByRole("button", { name: "Elegir" }));
  await userEvent.click(screen.getByRole("button", { name: "Suprimir datos" }));
  const d = await screen.findByRole("dialog");
  expect(d).toHaveTextContent("mensajes");
  expect(d).toHaveTextContent("quedan en el sistema de ventas");
  expect(d).toHaveTextContent("No se puede deshacer");
  const campo = within(d).getByRole("textbox", { name: /Para confirmar, escribí BORRAR/ });
  expect(campo).toBeRequired();
  expect(campo).toHaveAttribute("pattern", "BORRAR");
});
