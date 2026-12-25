// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { cambiarBorrador, hayAlgoSinEnviar } from "@/lib/bandeja/redactor";
import { BotonSalir } from "./salir";

/** Una acción que redirige rechaza su promesa en el navegador: así avisa Next que hay que ir a otra página. */
const salir = vi.hoisted(() => vi.fn(async () => Promise.reject(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/entrar;307;" }))));
vi.mock("@/app/entrar/acciones", () => ({ salir }));

class Atrapa extends Component<{ children: ReactNode }> {
  state = { fue: false };
  static getDerivedStateFromError = () => ({ fue: true });
  render() {
    return this.state.fue ? null : this.props.children;
  }
}

it("con algo sin enviar pregunta antes, y al salir no queda nada en memoria", async () => {
  cambiarBorrador("yo:a", { texto: "Sin mandar" });
  // En la aplicación, a ese rechazo lo atiende Next.
  render(<BotonSalir />, { wrapper: Atrapa });
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  await screen.findByRole("dialog", { name: "Tenés mensajes sin enviar" });
  expect(salir).not.toHaveBeenCalled();
  expect(hayAlgoSinEnviar()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Salir igual" }));
  await waitFor(() => expect(hayAlgoSinEnviar()).toBe(false));
  expect(salir).toHaveBeenCalledOnce();
});
