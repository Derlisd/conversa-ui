// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/ruteo/tablero" }));
import { PestanasDeRuteo } from "./pestanas";

afterEach(cleanup);
describe("pestañas del ruteo", () => {
  it("el AGENTE no ve las del ADMIN", () => {
    render(<PestanasDeRuteo esAgente />);
    for (const n of ["Configuración", "Vendedores", "Equipos"]) expect(screen.queryByRole("link", { name: n })).toBeNull();
    for (const n of ["Ausencias", "Transición", "Tablero", "Mi atención"]) expect(screen.getByRole("link", { name: n })).toBeTruthy();
  });
  it("el ADMIN las ve todas", () => {
    render(<PestanasDeRuteo />);
    expect(screen.getAllByRole("link")).toHaveLength(7);
  });
});
