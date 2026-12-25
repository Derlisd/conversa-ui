// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const acciones = vi.hoisted(() => ({ crearVistaAction: vi.fn(), editarVistaAction: vi.fn(), eliminarVistaAction: vi.fn() }));
const apiFetch = vi.hoisted(() => vi.fn());
const pedir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/bandeja/cliente", () => ({ pedir }));
vi.mock("next/navigation", () => ({ useRouter: () => router, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("./acciones", () => acciones);

import type { Vista } from "@/lib/bandeja/tipos";
import { leerConsultaVistas } from "./consulta";
import Vistas from "./page";
import { TablaVistas } from "./tabla";

const una: Vista = { id: "v1", nombre: "Pendientes", filtros: { sin_responder: true, pestania: "todas" }, orden_lista: "prioridad", de_empresa: true, equipo_id: null };
const montar = (items = [una], params: Record<string, string> = {}, total = items.length) =>
  render(<TablaVistas lectura={{ items, total, pagina: 1, tamanio: 20 }} consulta={leerConsultaVistas(params)} equipos={[]} />);

beforeEach(() => {
  vi.clearAllMocks();
  pedir.mockResolvedValue([]);
});
afterEach(cleanup);

describe("vistas de la empresa", () => {
  it("la lista pagina en servidor", async () => {
    montar([una], {}, 45);
    await userEvent.click(screen.getByRole("link", { name: "Siguiente" }));
    expect(router.push).toHaveBeenCalledWith("/ajustes-bandeja/vistas?pagina=2");
    apiFetch.mockImplementation(async (ruta: string) => (ruta === "/bandeja/equipos" ? [] : { items: [], total: 45, pagina: 2, tamanio: 20 }));
    await Vistas({ searchParams: Promise.resolve({ pagina: "2", q: "pen" }) });
    expect(apiFetch).toHaveBeenCalledWith("/bandeja/vistas/empresa?pagina=2&tamanio=20&q=pen&orden=nombre&dir=asc");
  });

  it("resume quién la ve y qué filtra", () => {
    montar();
    expect(screen.getAllByText("Todos")[0]).toBeTruthy();
    expect(screen.getAllByText(/Sin responder/)[0]).toBeTruthy();
  });

  it("dos vistas que difieren por persona, canal y etiqueta muestran los nombres, con una lectura por catálogo", async () => {
    const id = (n: number) => `${n}d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11`;
    pedir.mockImplementation(async (ruta: string) => {
      if (ruta === "canales") return [{ id: id(3), nombre: "Canal norte" }, { id: id(4), nombre: "Canal sur" }];
      const items =
        ruta === "personas"
          ? [{ usuario_id: id(1), nombre: "Persona uno" }, { usuario_id: id(2), nombre: "Persona dos" }]
          : [{ id: id(5), nombre: "Urgente" }, { id: id(6), nombre: "Reclamo" }];
      return { items, total: 2, pagina: 1, tamanio: 100 };
    });
    montar([
      { ...una, id: "a", nombre: "A", filtros: { asignado: id(1), canal_id: id(3), etiqueta_ids: [id(5)] } },
      { ...una, id: "b", nombre: "B", filtros: { asignado: id(2), canal_id: id(4), etiqueta_ids: [id(6)] } },
    ]);
    expect((await screen.findAllByText(/Asignado: Persona uno · Canal: Canal norte · Etiqueta: Urgente/))[0]).toBeTruthy();
    expect(screen.getAllByText(/Asignado: Persona dos · Canal: Canal sur · Etiqueta: Reclamo/)[0]).toBeTruthy();
    for (const ruta of ["personas", "canales", "etiquetas"]) expect(pedir.mock.calls.filter((c) => c[0] === ruta)).toHaveLength(1);
  });

  it("eliminar pide confirmación", async () => {
    acciones.eliminarVistaAction.mockResolvedValue({ hecho: "ok" });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Eliminar Pendientes" })[0]);
    expect(acciones.eliminarVistaAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Eliminar la vista" }));
    await waitFor(() => expect(acciones.eliminarVistaAction).toHaveBeenCalledWith("", "v1"));
  });
});
