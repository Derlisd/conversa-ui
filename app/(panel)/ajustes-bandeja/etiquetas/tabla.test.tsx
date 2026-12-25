// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const acciones = vi.hoisted(() => ({ crearEtiquetaAction: vi.fn(), editarEtiquetaAction: vi.fn(), eliminarEtiquetaAction: vi.fn() }));
const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("./acciones", () => acciones);

import { leerConsultaEtiquetas } from "./consulta";
import Etiquetas from "./page";
import { TablaEtiquetas } from "./tabla";

const una = { id: "e1", nombre: "Mayorista", color: "#2563eb", usos: 3 };
const montar = (items = [una], params: Record<string, string> = {}, total = items.length) =>
  render(<TablaEtiquetas lectura={{ items, total, pagina: 1, tamanio: 20 }} consulta={leerConsultaEtiquetas(params)} />);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("etiquetas", () => {
  it("la búsqueda y la página van a la URL y a la API", async () => {
    montar([una], {}, 45);
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar etiquetas" }), "may");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/ajustes-bandeja/etiquetas?q=may"));
    await userEvent.click(await screen.findByRole("link", { name: /Siguiente/ }));
    expect(router.push).toHaveBeenCalledWith("/ajustes-bandeja/etiquetas?pagina=2");

    apiFetch.mockResolvedValue({ items: [], total: 45, pagina: 2, tamanio: 20 });
    await Etiquetas({ searchParams: Promise.resolve({ q: "may", pagina: "2", orden: "usos", dir: "desc" }) });
    expect(apiFetch).toHaveBeenCalledWith("/bandeja/etiquetas?pagina=2&tamanio=20&q=may&orden=usos&dir=desc");
  });

  it("vacío con y sin búsqueda", () => {
    montar([]);
    expect(screen.getByText("Todavía no hay etiquetas.")).toBeTruthy();
    cleanup();
    montar([], { q: "zzz" });
    expect(screen.getByText("Nada coincide con la búsqueda.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Limpiar la búsqueda" })).toBeTruthy();
  });

  it("ETIQUETA_REPETIDA muestra el mensaje en el diálogo", async () => {
    acciones.crearEtiquetaAction.mockResolvedValue({ error: "Ya hay una etiqueta con ese nombre." });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Nueva etiqueta" }));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Mayorista");
    await userEvent.click(screen.getByRole("button", { name: "Crear etiqueta" }));
    expect(await screen.findByText("Ya hay una etiqueta con ese nombre.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("mientras envía, Escape no cierra el formulario", async () => {
    let soltar: (r: object) => void = () => {};
    acciones.crearEtiquetaAction.mockReturnValue(new Promise((ok) => (soltar = ok)));
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Nueva etiqueta" }));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Nueva");
    await userEvent.click(screen.getByRole("button", { name: "Crear etiqueta" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeTruthy();
    soltar({ hecho: "Creamos la etiqueta." });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("un color mal escrito no llega a la API", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Nueva etiqueta" }));
    await userEvent.type(screen.getByLabelText(/^Nombre/), "Nueva");
    const codigo = screen.getByLabelText(/Código de color/);
    await userEvent.clear(codigo);
    await userEvent.type(codigo, "rojo");
    await userEvent.click(screen.getByRole("button", { name: "Crear etiqueta" }));
    expect(acciones.crearEtiquetaAction).not.toHaveBeenCalled();
  });

  it("editar manda nombre y color", async () => {
    acciones.editarEtiquetaAction.mockResolvedValue({ hecho: "Guardamos la etiqueta." });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Editar Mayorista" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Color rojo" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(acciones.editarEtiquetaAction).toHaveBeenCalledWith("", "e1", { nombre: "Mayorista", color: "#dc2626" }));
  });

  it("eliminar pide confirmación y dice de cuántas conversaciones se quita", async () => {
    acciones.eliminarEtiquetaAction.mockResolvedValue({ hecho: "Eliminamos la etiqueta." });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Eliminar Mayorista" })[0]);
    expect(screen.getByRole("dialog").textContent).toContain("Se quita de 3 conversaciones.");
    expect(acciones.eliminarEtiquetaAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Eliminar la etiqueta" }));
    await waitFor(() => expect(acciones.eliminarEtiquetaAction).toHaveBeenCalledWith("", "e1"));
  });
});
