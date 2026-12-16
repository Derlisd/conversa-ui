// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MenuAcciones } from "./MenuAcciones";

const acciones = [
  { id: "clave", etiqueta: "Restablecer contraseña" },
  { id: "quitar", etiqueta: "Quitar de la empresa", destructiva: true },
];

describe("MenuAcciones", () => {
  it("cerrado no muestra las acciones; abierto las lista y elegir avisa el id", async () => {
    const alElegir = vi.fn();
    render(<MenuAcciones acciones={acciones} alElegir={alElegir} contexto="ana@x.com" />);
    expect(screen.queryByRole("menuitem")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Más acciones (ana@x.com)" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Restablecer contraseña", "Quitar de la empresa"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Quitar de la empresa" }));
    expect(alElegir).toHaveBeenCalledWith("quitar", expect.any(HTMLElement));
    expect(screen.queryByRole("menuitem")).toBeNull();
  });
  it("la acción destructiva se marca como tal", async () => {
    render(<MenuAcciones acciones={acciones} alElegir={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Más acciones" }));
    expect(screen.getByRole("menuitem", { name: "Quitar de la empresa" })).toHaveAttribute("data-variant", "destructive");
  });
});
