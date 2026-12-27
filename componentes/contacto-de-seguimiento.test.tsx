// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContactoDeSeguimiento } from "./contacto-de-seguimiento";

describe("el cliente de un recordatorio", () => {
  it("con teléfono se ve como siempre", () => {
    const { container } = render(<ContactoDeSeguimiento f={{ contacto: { nombre: "Ana", telefono: "+595 ••• 0000" }, canal_tipo: "WHATSAPP" }} />);
    expect(container).toHaveTextContent("Ana+595 ••• 0000");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it.each([
    [null, "Cliente de Instagram"],
    ["Ana", "Ana"],
  ])("sin teléfono muestra el canal (nombre %s)", (nombre, titulo) => {
    render(<ContactoDeSeguimiento f={{ contacto: { nombre, telefono: null }, canal_tipo: "INSTAGRAM" }} />);
    expect(screen.getByText(titulo)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Instagram" })).toBeInTheDocument();
    expect(screen.getByText("Instagram")).toBeInTheDocument();
  });
});
