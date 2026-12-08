// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("./acciones", () => ({
  cambiarRolAction: vi.fn(),
  quitarPersonaAction: vi.fn(async () => ({ hecho: "ok" })),
  restablecerContrasenaAction: vi.fn(async () => ({ hecho: "ok", password: "Clave-inventada-1" })),
}));

import { TablaEquipo } from "./tabla";

afterEach(() => {
  cleanup();
  replace.mockClear();
});
const consulta = { q: "", rol: "" as const, pagina: 1, tamanio: 20 };
const filas = [
  { id: "1", email: "ana@x.co", rol: "ADMIN" as const, alta: "01 ene 2026", ultimoIngreso: "nunca entró", bloqueada: false, propia: true },
  { id: "2", email: "beto@x.co", rol: "AGENTE" as const, alta: "02 ene 2026", ultimoIngreso: "03 ene 2026", bloqueada: true, propia: false },
];

describe("TablaEquipo", () => {
  const abrirMenu = (email: string) => userEvent.click(screen.getAllByRole("button", { name: `Más acciones (${email})` })[0]);
  it("lista las personas con su rol y marca la bloqueada; lo secundario va en el menú", async () => {
    render(<TablaEquipo filas={filas} total={2} consulta={consulta} />);
    expect(screen.getAllByText("ana@x.co").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bloqueada").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Cambiar el rol de beto@x.co" })[0]).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quitar a beto@x.co" })).toBeNull();
    await abrirMenu("beto@x.co");
    expect(screen.getByRole("menuitem", { name: "Quitar" })).toBeTruthy();
  });
  it("quitar pide confirmación que nombra la consecuencia", async () => {
    render(<TablaEquipo filas={filas} total={2} consulta={consulta} />);
    await abrirMenu("beto@x.co");
    await userEvent.click(screen.getByRole("menuitem", { name: "Quitar" }));
    expect(screen.getByRole("dialog").textContent).toContain("deja de poder entrar");
  });
  it("restablecer muestra la contraseña nueva en una CajaSecreto, una vez", async () => {
    render(<TablaEquipo filas={filas} total={2} consulta={consulta} />);
    await abrirMenu("beto@x.co");
    await userEvent.click(screen.getByRole("menuitem", { name: "Restablecer contraseña" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, restablecer" }));
    expect((await screen.findByLabelText("Contraseña nueva")).textContent).toBe("Clave-inventada-1");
    await userEvent.click(screen.getByRole("button", { name: "Ya la guardé" }));
    expect(screen.queryByLabelText("Contraseña nueva")).toBeNull();
  });
  it("en la fila propia no se ofrece restablecer la contraseña", async () => {
    render(<TablaEquipo filas={filas} total={2} consulta={consulta} />);
    await abrirMenu("ana@x.co");
    expect(screen.queryByRole("menuitem", { name: "Restablecer contraseña" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Quitar" })).toBeTruthy();
  });
  it("sin personas con filtro dice que nada coincide", () => {
    render(<TablaEquipo filas={[]} total={0} consulta={{ ...consulta, q: "zzz" }} />);
    expect(screen.getByText("Ninguna persona coincide con la búsqueda.")).toBeTruthy();
  });
});
