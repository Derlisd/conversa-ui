// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
  it.each([
    ["Persona Uno", "PU"],
    ["  persona   del medio  dos ", "PD"],
    ["Cliente", "C"],
    ["Ángela Ñandú", "ÁÑ"],
    ["(Persona) 👍 Uno", "PU"],
  ])("«%s» -> %s", (nombre, iniciales) => {
    render(<Avatar nombre={nombre} />);
    expect(screen.getByRole("img", { name: nombre.trim().replace(/\s+/g, " ") })).toHaveTextContent(iniciales);
  });

  it.each([null, "", "   ", "+000 000 000"])("sin letras (%j) muestra ícono con aria-label", (nombre) => {
    render(<Avatar nombre={nombre} />);
    const avatar = screen.getByRole("img", { name: nombre?.trim() || "Sin nombre" });
    expect(avatar).toHaveTextContent("");
    expect(avatar.querySelector("svg")).not.toBeNull();
  });

  it("tiene dos tamaños fijos y acepta clases", () => {
    render(
      <>
        <Avatar nombre="Persona Uno" tamano="sm" className="extra" />
        <Avatar nombre="Persona Dos" />
      </>,
    );
    expect(screen.getByRole("img", { name: "Persona Uno" })).toHaveClass("size-7", "shrink-0", "extra");
    expect(screen.getByRole("img", { name: "Persona Dos" })).toHaveClass("size-9", "shrink-0");
  });
});
