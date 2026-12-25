// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { MarcoBandeja } from "./marco";

/** jsdom no evalúa consultas de contenedor: lo que se ve en cada ancho se afirma por las clases. */
const marco = (abierta: boolean, extra: Partial<ComponentProps<typeof MarcoBandeja>> = {}) => (
  <MarcoBandeja
    cabecera={<h1>Bandeja</h1>}
    navegacion={
      <nav aria-label="Pestañas">
        <button data-cierra-hoja>Todas</button>
      </nav>
    }
    lista={<p>la lista</p>}
    hilo={<p>el hilo</p>}
    panel={<p>el panel</p>}
    abierta={abierta}
    {...extra}
  />
);
const columna = (texto: string) => screen.getByText(texto).closest("[data-columna]")!;

describe("MarcoBandeja", () => {
  it("sin conversación abierta, en angosto se ve solo la lista", () => {
    render(marco(false));
    expect(columna("la lista").className).not.toMatch(/(^| )hidden( |$)/);
    expect(columna("el hilo")).toHaveClass("hidden", "@3xl:flex");
    expect(screen.queryByText("el panel")).not.toBeInTheDocument();
  });

  it("abierta, en angosto se ve solo el hilo: la cabecera de la bandeja le deja el lugar", () => {
    const { rerender } = render(marco(true));
    expect(columna("la lista")).toHaveClass("hidden", "@3xl:flex");
    expect(columna("el hilo").className).not.toMatch(/(^| )hidden( |$)/);
    expect(screen.getByRole("banner")).toHaveClass("hidden", "@3xl:flex");
    rerender(marco(false));
    expect(screen.getByRole("banner").className).not.toMatch(/(^| )hidden( |$)/);
  });

  const hilo = (verCliente?: () => void) => (verCliente ? <button onClick={verCliente}>Ver</button> : <p>sin panel</p>);

  it("el panel va fijo en ancho y en un cajón que abre la conversación antes", () => {
    render(marco(true, { hilo }));
    expect(columna("el panel")).toHaveClass("hidden", "@7xl:flex");
    fireEvent.click(screen.getByRole("button", { name: "Ver" }));
    expect(within(screen.getByRole("dialog", { name: "Cliente" })).getByText("el panel")).toBeInTheDocument();
  });

  it("sin panel no hay qué abrir, y si se va con el cajón abierto no vuelve solo", () => {
    const { rerender } = render(marco(true, { hilo }));
    fireEvent.click(screen.getByRole("button", { name: "Ver" }));
    rerender(marco(true, { hilo, panel: undefined }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("sin panel")).toBeInTheDocument();
    rerender(marco(true, { hilo }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("las vistas se abren en un cajón que se cierra al elegir", () => {
    render(marco(false));
    fireEvent.click(screen.getByRole("button", { name: "Vistas" }));
    const hoja = screen.getByRole("dialog", { name: "Vistas" });
    fireEvent.click(within(hoja).getByRole("button", { name: "Todas" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
