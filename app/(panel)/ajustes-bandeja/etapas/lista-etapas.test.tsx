// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Etapa } from "@/lib/bandeja/tipos";

const acciones = vi.hoisted(() => ({ crearEtapaAction: vi.fn(), editarEtapaAction: vi.fn(), ordenarEtapasAction: vi.fn(), eliminarEtapaAction: vi.fn() }));
const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("./acciones", () => acciones);

import { ListaEtapas } from "./lista-etapas";
import Etapas from "./page";

const etapa = (id: string, nombre: string, orden: number, extra: Partial<Etapa> = {}): Etapa => ({ id, nombre, color: "#2563eb", orden, tipo: "ABIERTA", clave: null, ...extra });
const TODAS = [etapa("a", "Nuevo", 0, { clave: "NUEVA" }), etapa("b", "Interesado", 1), etapa("c", "Visita", 2), etapa("g", "Ganado", 3, { tipo: "GANADA", clave: "GANADA" }), etapa("p", "Perdido", 4, { tipo: "PERDIDA", clave: "PERDIDA" })];

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(acciones).forEach((a) => a.mockResolvedValue({ hecho: "Listo." }));
});
afterEach(cleanup);

describe("etapas del tablero", () => {
  it("la página las lee de la API", async () => {
    apiFetch.mockResolvedValue({ items: TODAS });
    await Etapas();
    expect(apiFetch).toHaveBeenCalledWith("/bandeja/etapas");
  });

  it("ganada y perdida no se ordenan ni se eliminan", () => {
    render(<ListaEtapas etapas={TODAS} />);
    expect(screen.queryByRole("button", { name: "Eliminar Ganado" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subir Perdido" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Subir Nuevo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Visita" })).toBeDisabled();
  });

  it("crear y renombrar mandan nombre y color", async () => {
    render(<ListaEtapas etapas={TODAS} />);
    await userEvent.click(screen.getByRole("button", { name: "Nueva etapa" }));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Presupuesto");
    await userEvent.click(screen.getByRole("button", { name: "Color verde" }));
    await userEvent.click(screen.getByRole("button", { name: "Crear etapa" }));
    expect(acciones.crearEtapaAction).toHaveBeenCalledWith("", { nombre: "Presupuesto", color: "#16a34a" });
    await userEvent.click(screen.getByRole("button", { name: "Editar Visita" }));
    await userEvent.clear(screen.getByLabelText(/^Nombre/));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Turno");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(acciones.editarEtapaAction).toHaveBeenCalledWith("", "c", { nombre: "Turno", color: "#2563eb" });
  });

  it("ordenar manda todas las abiertas en el orden nuevo", async () => {
    render(<ListaEtapas etapas={TODAS} />);
    await userEvent.click(screen.getByRole("button", { name: "Subir Visita" }));
    await waitFor(() => expect(acciones.ordenarEtapasAction).toHaveBeenCalledWith("", ["a", "c", "b"]));
  });

  it("eliminar obliga a elegir a dónde pasan las conversaciones", async () => {
    render(<ListaEtapas etapas={TODAS} />);
    await userEvent.click(screen.getByRole("button", { name: "Eliminar Visita" }));
    const dialogo = screen.getByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Eliminar la etapa" }));
    expect(within(dialogo).getByText("Elegí a qué etapa pasan.")).toBeInTheDocument();
    expect(acciones.eliminarEtapaAction).not.toHaveBeenCalled();
    await userEvent.click(within(dialogo).getByRole("combobox", { name: "Pasar sus conversaciones a" }));
    await userEvent.click(screen.getByRole("option", { name: "Interesado" }));
    await userEvent.click(within(dialogo).getByRole("button", { name: "Eliminar la etapa" }));
    await waitFor(() => expect(acciones.eliminarEtapaAction).toHaveBeenCalledWith("", "c", "b"));
  });

  it("con dos abiertas no se elimina y con ocho no se crea", () => {
    const { unmount } = render(<ListaEtapas etapas={[TODAS[0], TODAS[1], TODAS[3], TODAS[4]]} />);
    expect(screen.getByRole("button", { name: "Eliminar Nuevo" })).toBeDisabled();
    unmount();
    render(<ListaEtapas etapas={Array.from({ length: 8 }, (_, i) => etapa(`e${i}`, `Etapa ${i}`, i))} />);
    expect(screen.getByRole("button", { name: "Nueva etapa" })).toBeDisabled();
  });
});
