// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CanalesCaidos } from "./canales-caidos";

const whatsapp = { id: "k1", nombre: "+15550001111", tipo: "WHATSAPP", de_meta: true } as const;

describe("el aviso de un canal que dejó de funcionar", () => {
  it("a quien administra le da el enlace para arreglarlo", () => {
    render(<CanalesCaidos canales={[whatsapp]} rol="ADMIN" />);
    expect(screen.getByRole("alert")).toHaveTextContent("WhatsApp +15550001111 dejó de funcionar: Meta rechazó el identificador de acceso");
    expect(screen.getByRole("link", { name: "Renovarlo en Canales" })).toHaveAttribute("href", "/canales");
  });

  it("a quien atiende le dice a quién avisar, sin enlace", () => {
    render(<CanalesCaidos canales={[whatsapp]} rol="AGENTE" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Avisale a quien administra la cuenta");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("uno por canal; el que no es de Meta no la nombra", () => {
    render(<CanalesCaidos canales={[whatsapp, { ...whatsapp, id: "k2", nombre: "Ventas", de_meta: false }]} rol="ADMIN" />);
    const [, otro] = screen.getAllByRole("alert");
    expect(otro).toHaveTextContent("WhatsApp Ventas dejó de funcionar: el proveedor rechazó las credenciales");
  });

  it("sin caídos (o con una API anterior) no dice nada", () => {
    const { container, rerender } = render(<CanalesCaidos canales={[]} rol="ADMIN" />);
    rerender(<CanalesCaidos canales={undefined} rol="ADMIN" />);
    expect(container).toBeEmptyDOMElement();
  });
});
