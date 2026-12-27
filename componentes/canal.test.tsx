// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IconoCanal } from "./canal";

describe("IconoCanal", () => {
  it.each([
    ["WHATSAPP", "WhatsApp"],
    ["INSTAGRAM", "Instagram"],
    ["MESSENGER", "Messenger"],
    ["SMS", "SMS"],
    ["EMAIL", "Correo"],
    ["WEBHOOK", "Webhook"],
  ])("%s tiene nombre accesible «%s»", (tipo, nombre) => {
    render(<IconoCanal tipo={tipo} />);
    expect(screen.getByRole("img", { name: nombre })).toHaveAttribute("title", nombre);
  });

  it("cada canal tiene su forma: se reconoce sin color", () => {
    const formas = ["WHATSAPP", "INSTAGRAM", "MESSENGER", "SMS", "EMAIL", "WEBHOOK"].map((tipo) => render(<IconoCanal tipo={tipo} />).container.querySelector("svg")!.innerHTML);
    expect(new Set(formas).size).toBe(6);
  });
});
