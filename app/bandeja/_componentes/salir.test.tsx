// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { cambiarBorrador, hayAlgoSinEnviar, vaciarEntradas } from "@/lib/bandeja/redactor";
import { BotonSalir } from "./salir";

/** Una acción que redirige rechaza su promesa en el navegador: así avisa Next que hay que ir a otra página. */
const salir = vi.hoisted(() => vi.fn());
vi.mock("@/app/entrar/acciones", () => ({ salir }));

beforeEach(() => void salir.mockReset().mockRejectedValue(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/entrar;307;" })));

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

it("si no se pudo salir, lo escrito sigue", async () => {
  salir.mockRejectedValue(new TypeError("red"));
  cambiarBorrador("yo:a", { texto: "Sin mandar" });
  render(<BotonSalir />, { wrapper: Atrapa });
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  fireEvent.click(await screen.findByRole("button", { name: "Salir igual" }));
  await waitFor(() => expect(salir).toHaveBeenCalledOnce());
  await new Promise((r) => setTimeout(r, 20));
  expect(hayAlgoSinEnviar()).toBe(true);
  vaciarEntradas();
});

it("salir avisa a las demás pestañas, también sin nada escrito", async () => {
  const otra = new BroadcastChannel("bandeja-persona");
  const llego = vi.fn();
  otra.onmessage = (e) => llego(e.data);
  render(<BotonSalir />, { wrapper: Atrapa });
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  await waitFor(() => expect(llego).toHaveBeenCalledWith({ salio: true }));
  otra.close();
});
