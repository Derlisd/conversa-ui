// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { cambiarBorrador, hayAlgoSinEnviar } from "@/lib/bandeja/redactor";
import { BotonSalir } from "./salir";

const salir = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/app/entrar/acciones", () => ({ salir }));

it("con algo sin enviar pregunta antes, y al salir no queda nada en memoria", async () => {
  cambiarBorrador("yo:a", { texto: "Sin mandar" });
  render(<BotonSalir />);
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  await screen.findByRole("dialog", { name: "Tenés mensajes sin enviar" });
  expect(salir).not.toHaveBeenCalled();
  expect(hayAlgoSinEnviar()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Salir igual" }));
  await waitFor(() => expect(hayAlgoSinEnviar()).toBe(false));
  expect(salir).toHaveBeenCalledOnce();
});
