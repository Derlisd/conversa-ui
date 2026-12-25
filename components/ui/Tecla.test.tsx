// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tecla } from "./Tecla";

describe("Tecla", () => {
  it("es un <kbd> con su texto", () => {
    render(<Tecla className="extra">Ctrl K</Tecla>);
    const tecla = screen.getByText("Ctrl K");
    expect(tecla.tagName).toBe("KBD");
    expect(tecla).toHaveClass("extra");
  });
});
