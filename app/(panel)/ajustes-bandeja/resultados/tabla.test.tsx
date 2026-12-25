// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const acciones = vi.hoisted(() => ({ crearResultadoAction: vi.fn(), editarResultadoAction: vi.fn(), eliminarResultadoAction: vi.fn() }));
const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("./acciones", () => acciones);

import { leerConsultaResultados } from "./consulta";
import Resultados from "./page";
import { TablaResultados } from "./tabla";

const uno = { id: "r1", nombre: "Venta", orden: 1, activo: true };
const montar = (items = [uno], params: Record<string, string> = {}) =>
  render(<TablaResultados lectura={{ items, total: items.length, pagina: 1, tamanio: 20 }} consulta={leerConsultaResultados(params)} />);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("resultados de cierre", () => {
  it("el filtro Activos/Archivados va a la URL y a la API", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: /Filtros/ }));
    await userEvent.selectOptions(screen.getByLabelText("Estado del resultado"), "false");
    expect(router.push).toHaveBeenCalledWith("/ajustes-bandeja/resultados?activos=false");
    apiFetch.mockResolvedValue({ items: [], total: 0, pagina: 1, tamanio: 20 });
    await Resultados({ searchParams: Promise.resolve({ activos: "false" }) });
    expect(apiFetch).toHaveBeenCalledWith("/bandeja/resultados?pagina=1&tamanio=20&orden=orden&dir=asc&activos=false");
  });

  it("vacío con y sin búsqueda", () => {
    montar([]);
    expect(screen.getByText("Todavía no hay resultados.")).toBeTruthy();
    cleanup();
    montar([], { activos: "true" });
    expect(screen.getByText("Nada coincide con la búsqueda.")).toBeTruthy();
  });

  it("crear manda nombre y orden, sin «activo»", async () => {
    acciones.crearResultadoAction.mockResolvedValue({ hecho: "ok" });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Nuevo resultado" }));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Sin interés");
    await userEvent.click(screen.getByRole("button", { name: "Crear resultado" }));
    await waitFor(() => expect(acciones.crearResultadoAction).toHaveBeenCalledWith("", { nombre: "Sin interés", orden: 0 }));
  });

  it("editar puede archivar", async () => {
    acciones.editarResultadoAction.mockResolvedValue({ hecho: "ok" });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Editar Venta" })[0]);
    await userEvent.click(screen.getByRole("switch", { name: "Activo" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(acciones.editarResultadoAction).toHaveBeenCalledWith("", "r1", { nombre: "Venta", orden: 1, activo: false }));
  });

  it("eliminar pide confirmación y avisa que puede quedar archivado", async () => {
    acciones.eliminarResultadoAction.mockResolvedValue({ hecho: "ok" });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Eliminar Venta" })[0]);
    expect(screen.getByRole("dialog").textContent).toContain("Si ya se usó, queda archivado.");
    expect(acciones.eliminarResultadoAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Eliminar el resultado" }));
    await waitFor(() => expect(acciones.eliminarResultadoAction).toHaveBeenCalledWith("", "r1"));
  });
});
