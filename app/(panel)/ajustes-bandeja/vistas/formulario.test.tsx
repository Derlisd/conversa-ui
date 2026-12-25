// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ crearVistaAction: vi.fn(), editarVistaAction: vi.fn() }));
const pedir = vi.hoisted(() => vi.fn());
vi.mock("./acciones", () => acciones);
vi.mock("@/lib/bandeja/cliente", () => ({ pedir }));

import type { Vista } from "@/lib/bandeja/tipos";
import { FormularioVista } from "./formulario";

const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const montar = (vista?: Vista) => render(<FormularioVista vista={vista} equipos={[{ id: E1, nombre: "Equipo uno", utilizable: true }]} alTerminar={vi.fn()} alCancelar={vi.fn()} />);

beforeEach(() => {
  vi.clearAllMocks();
  pedir.mockResolvedValue([]);
  acciones.crearVistaAction.mockResolvedValue({ hecho: "ok" });
  acciones.editarVistaAction.mockResolvedValue({ hecho: "ok" });
});
afterEach(cleanup);

describe("formulario de vista de empresa", () => {
  it("manda solo los filtros elegidos", async () => {
    montar();
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Pendientes");
    await userEvent.click(screen.getByRole("button", { name: "Sin responder" }));
    await userEvent.click(screen.getByRole("button", { name: "Crear vista" }));
    await waitFor(() =>
      expect(acciones.crearVistaAction).toHaveBeenCalledWith("", { nombre: "Pendientes", filtros: { sin_responder: true, pestania: "todas" }, orden_lista: "prioridad", equipo_id: null }),
    );
  });

  it("editar conserva desde y hasta, la pestaña y el texto buscado", async () => {
    montar({ id: "v1", nombre: "Del mes", filtros: { desde: "2026-12-01", hasta: "2026-12-31", q: "factura", pestania: "equipo" }, orden_lista: "recientes", de_empresa: true, equipo_id: E1 });
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(acciones.editarVistaAction).toHaveBeenCalledWith("", "v1", {
        nombre: "Del mes",
        filtros: { desde: "2026-12-01", hasta: "2026-12-31", q: "factura", pestania: "equipo" },
        orden_lista: "recientes",
        equipo_id: E1,
      }),
    );
  });

  it("un filtro guardado que dejó de valer no impide guardar", async () => {
    montar({ id: "v1", nombre: "Vieja", filtros: { sla: "otro" as never, equipo_id: "no-es-uuid", sin_responder: true, pestania: "todas" }, orden_lista: "prioridad", de_empresa: true, equipo_id: null });
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(acciones.editarVistaAction.mock.calls[0][2].filtros).toEqual({ sin_responder: true, pestania: "todas" }));
  });

  it("sin nombre no llama a la API", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Crear vista" }));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(acciones.crearVistaAction).not.toHaveBeenCalled();
  });

  it("las cerradas no se ordenan por prioridad", async () => {
    montar();
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Cerradas");
    await userEvent.selectOptions(screen.getByLabelText("Se abre en"), "cerradas");
    await userEvent.click(screen.getByRole("button", { name: "Crear vista" }));
    await waitFor(() => expect(acciones.crearVistaAction.mock.calls[0][1].orden_lista).toBe("recientes"));
  });
});
