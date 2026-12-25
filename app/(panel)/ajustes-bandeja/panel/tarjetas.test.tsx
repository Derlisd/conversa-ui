// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ guardarTarjetasAction: vi.fn() }));
vi.mock("./acciones", () => acciones);

import { Tarjetas } from "./tarjetas";

const claves = ["cliente", "carrito", "descuento", "pedidos", "oportunidad", "seguimientos", "resumenes", "ruteo", "costo"] as const;
const todas = claves.map((clave) => ({ clave, activa: clave !== "carrito" }));

beforeEach(() => {
  vi.clearAllMocks();
  acciones.guardarTarjetasAction.mockResolvedValue({ hecho: "Guardamos el panel." });
});
afterEach(cleanup);

describe("tarjetas del panel del cliente", () => {
  it("subir la segunda y guardar manda las 9 con el orden nuevo y su activa", async () => {
    render(<Tarjetas tarjetas={todas} />);
    await userEvent.click(screen.getByRole("button", { name: "Subir Carrito" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(acciones.guardarTarjetasAction).toHaveBeenCalled());
    const enviado = acciones.guardarTarjetasAction.mock.calls[0][0];
    expect(enviado).toHaveLength(9);
    expect(enviado.slice(0, 3)).toEqual([{ clave: "carrito", activa: false }, { clave: "cliente", activa: true }, { clave: "descuento", activa: true }]);
  });

  it("no se puede subir la primera ni bajar la última", () => {
    render(<Tarjetas tarjetas={todas} />);
    expect((screen.getByRole("button", { name: "Subir Cliente" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bajar Costo (solo administradores)" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("apagar una tarjeta la manda con activa en falso", async () => {
    render(<Tarjetas tarjetas={todas} />);
    await userEvent.click(screen.getByRole("switch", { name: "Mostrar Pedidos" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(acciones.guardarTarjetasAction.mock.calls[0][0]).toContainEqual({ clave: "pedidos", activa: false }));
  });
});
