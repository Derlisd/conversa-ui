// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";
import { Campo } from "./Campo";

describe("Campo", () => {
  it("conecta etiqueta, ayuda y error con el control", () => {
    render(
      <Campo etiqueta="Kilómetros" ayuda="Ej.: 45" error="Obligatorio" requerido>
        <Input />
      </Campo>,
    );
    const input = screen.getByRole("textbox", { name: /Kilómetros/ });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAccessibleDescription("Obligatorio Ej.: 45");
    expect(screen.getByRole("alert")).toHaveTextContent("Obligatorio");
  });

  it("sin error no marca inválido", () => {
    render(
      <Campo etiqueta="Observaciones">
        <Input />
      </Campo>,
    );
    expect(screen.getByRole("textbox", { name: "Observaciones" })).not.toHaveAttribute("aria-invalid");
  });
});
