// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const acciones = vi.hoisted(() => ({ crearRespuestaAction: vi.fn(), editarRespuestaAction: vi.fn(), eliminarRespuestaAction: vi.fn() }));
const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => router, redirect: vi.fn(), unstable_rethrow: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("./acciones", () => acciones);

import { leerConsultaRespuestas } from "./consulta";
import Respuestas from "./page";
import { TablaRespuestas } from "./tabla";

const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const una = { id: "r1", atajo: "hola", titulo: "Saludo", texto: "Hola {{cliente}}", equipo_id: E1 };
const equipos = [{ id: E1, nombre: "Equipo uno", utilizable: true }];
const montar = (items = [una], params: Record<string, string> = {}, total = items.length) =>
  render(<TablaRespuestas lectura={{ items, total, pagina: 1, tamanio: 20 }} consulta={leerConsultaRespuestas(params)} equipos={equipos} empresa="Empresa de prueba" />);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("respuestas rápidas", () => {
  it("la lista pagina en servidor, con búsqueda y equipo", async () => {
    montar([una], {}, 45);
    await userEvent.click(screen.getByRole("link", { name: "Siguiente" }));
    expect(router.push).toHaveBeenCalledWith("/ajustes-bandeja/respuestas?pagina=2");
    await userEvent.click(screen.getByRole("button", { name: /Filtros/ }));
    await userEvent.selectOptions(screen.getByLabelText("Equipo de la respuesta"), E1);
    expect(router.push).toHaveBeenCalledWith(`/ajustes-bandeja/respuestas?equipo_id=${E1}`);
    apiFetch.mockImplementation(async (ruta: string) => (ruta.startsWith("/bandeja/respuestas") ? { items: [], total: 45, pagina: 2, tamanio: 20 } : ruta === "/bandeja/equipos" ? equipos : { nombre: "Empresa de prueba" }));
    await Respuestas({ searchParams: Promise.resolve({ pagina: "2", q: "ho", equipo_id: E1 }) });
    expect(apiFetch).toHaveBeenCalledWith(`/bandeja/respuestas?pagina=2&tamanio=20&q=ho&orden=atajo&dir=asc&equipo_id=${E1}`);
  });

  it("muestra el atajo con barra y para quién es", () => {
    montar();
    expect(screen.getAllByText("/hola")[0]).toBeTruthy();
    expect(screen.getAllByText("Equipo uno")[0]).toBeTruthy();
  });

  it("vacío con y sin búsqueda", () => {
    montar([]);
    expect(screen.getByText("Todavía no hay respuestas rápidas.")).toBeTruthy();
    cleanup();
    montar([], { q: "zz" });
    expect(screen.getByText("Nada coincide con la búsqueda.")).toBeTruthy();
  });

  it("eliminar pide confirmación", async () => {
    acciones.eliminarRespuestaAction.mockResolvedValue({ hecho: "ok" });
    montar();
    await userEvent.click(screen.getAllByRole("button", { name: "Eliminar /hola" })[0]);
    expect(acciones.eliminarRespuestaAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Eliminar la respuesta rápida" }));
    await waitFor(() => expect(acciones.eliminarRespuestaAction).toHaveBeenCalledWith("", "r1"));
  });
});
