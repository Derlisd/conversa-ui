// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("./_componentes/aplicacion", () => ({ AplicacionBandeja: ({ contexto }: { contexto: unknown }) => <pre data-testid="contexto">{JSON.stringify(contexto)}</pre> }));

import { ErrorApi } from "@/lib/api";
import { usarPersona } from "@/lib/bandeja/persona";
import { cambiarBorrador, leerEntrada, vaciarEntradas } from "@/lib/bandeja/redactor";
import ErrorDeBandeja from "./error";
import Bandeja from "./page";

const contexto = async () => {
  render(await Bandeja());
  return JSON.parse(screen.getByTestId("contexto").textContent ?? "");
};
const falla = (status: number, codigo?: string) => new ErrorApi(status, codigo ? { codigo } : null, "/bandeja/x");
/** `ajustes` es de ADMIN; `contadores`, de cualquiera con la bandeja habilitada. */
const api = (ajustes: unknown, contadores: unknown = {}) =>
  mocks.apiFetch.mockImplementation(async (ruta: string) => {
    const r = ruta === "/bandeja/ajustes" ? ajustes : contadores;
    if (r instanceof Error) throw r;
    return r;
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ usuarioId: "u1", tenantId: "e1" });
});

describe("la página de /bandeja", () => {
  it("sin sesión va a /entrar sin llamar a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(Bandeja()).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    ["CONECTA", false],
    ["CHATWOOT", true],
  ])("ajustes 200 es ADMIN; con modo %s, soloLectura %s", async (modo, soloLectura) => {
    api({ modo });
    expect(await contexto()).toEqual({ yo: "u1", rol: "ADMIN", soloLectura });
  });

  it("la pantalla es de la persona en esa empresa: con otra empresa empieza de nuevo", async () => {
    api({ modo: "CONECTA" });
    const una = await Bandeja();
    mocks.leerSesion.mockResolvedValue({ usuarioId: "u1", tenantId: "e2" });
    const otra = await Bandeja();
    expect([una, otra].map((e) => [e.key, e.props.persona])).toEqual([
      ["e1:u1", "e1:u1"],
      ["e2:u1", "e2:u1"],
    ]);
  });

  it("ajustes 403 y contadores 200 es AGENTE", async () => {
    api(falla(403), { mias: 0 });
    expect(await contexto()).toEqual({ yo: "u1", rol: "AGENTE", soloLectura: false });
  });

  it.each([
    [403, "BANDEJA_SOLO_ADMIN"],
    [409, "BANDEJA_EN_MODO_CHATWOOT"],
  ])("ajustes 403 y contadores %i %s: todavía no está habilitada, con salida", async (status, codigo) => {
    api(falla(403), falla(status, codigo));
    render(await Bandeja());
    expect(screen.getByRole("heading", { level: 1, name: "La bandeja todavía no está habilitada" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salir" })).toBeInTheDocument();
  });

  it("si dejó de estar habilitada con algo escrito, se ve para copiarlo, y salir avisa antes", async () => {
    cambiarBorrador("u1:c1", { texto: "A medio escribir" });
    cambiarBorrador("otra:c1", { texto: "De otra persona" });
    api(falla(403), falla(409, "BANDEJA_EN_MODO_CHATWOOT"));
    render(await Bandeja());
    expect(screen.getByText("A medio escribir")).toBeInTheDocument();
    expect(screen.queryByText("De otra persona")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    expect(await screen.findByRole("dialog", { name: "Tenés mensajes sin enviar" })).toBeInTheDocument();
    vaciarEntradas();
  });

  it("sin habilitar también es de una empresa: lo escrito en otra no se ve", async () => {
    usarPersona("e1:u1");
    cambiarBorrador("u1:c1", { texto: "Para un cliente de la primera" });
    mocks.leerSesion.mockResolvedValue({ usuarioId: "u1", tenantId: "e2" });
    api(falla(403), falla(409, "BANDEJA_EN_MODO_CHATWOOT"));
    render(await Bandeja());
    expect(screen.queryByText("Para un cliente de la primera")).not.toBeInTheDocument();
    expect(leerEntrada("u1:c1").borrador.texto).toBe("");
    usarPersona("e1:u1");
  });

  it.each([
    ["ajustes", falla(401), {}],
    ["contadores", falla(403), falla(401)],
  ])("un 401 de %s (empresa suspendida) va a /mi-empresa", async (_cual, ajustes, contadores) => {
    api(ajustes, contadores);
    await expect(Bandeja()).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("cualquier otro error se propaga: no se lee como «no habilitada»", async () => {
    api(falla(500));
    await expect(Bandeja()).rejects.toBeInstanceOf(ErrorApi);
    api(falla(403), falla(403));
    await expect(Bandeja()).rejects.toBeInstanceOf(ErrorApi);
  });
});

it("la pantalla de error deja reintentar y salir, a la vista", () => {
  const retry = vi.fn();
  render(<ErrorDeBandeja error={null} retry={retry} />);
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Salir" })).toBeInTheDocument();
  expect(screen.getByText("Salir")).not.toHaveClass("hidden");
});
