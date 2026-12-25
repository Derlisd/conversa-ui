// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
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
    onVolver={() => undefined}
    {...extra}
  />
);
const columna = (texto: string) => screen.getByText(texto).closest("[data-columna]")!;

describe("MarcoBandeja", () => {
  it("sin conversación abierta, en angosto se ve solo la lista", () => {
    render(marco(false));
    expect(columna("la lista").className).not.toMatch(/(^| )hidden( |$)/);
    expect(columna("el hilo")).toHaveClass("hidden", "@3xl:flex");
    expect(screen.queryByRole("button", { name: "Volver a la lista" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cliente" })).not.toBeInTheDocument();
    expect(screen.queryByText("el panel")).not.toBeInTheDocument();
  });

  it("abierta, se ve el hilo con botón «Volver a la lista»", () => {
    const onVolver = vi.fn();
    render(marco(true, { onVolver }));
    expect(columna("la lista")).toHaveClass("hidden", "@3xl:flex");
    expect(columna("el hilo").className).not.toMatch(/(^| )hidden( |$)/);
    fireEvent.click(screen.getByRole("button", { name: "Volver a la lista" }));
    expect(onVolver).toHaveBeenCalled();
  });

  it("el panel va fijo en ancho y en un cajón con «Cliente» antes", () => {
    render(marco(true));
    expect(columna("el panel")).toHaveClass("hidden", "@7xl:flex");
    fireEvent.click(screen.getByRole("button", { name: "Cliente" }));
    expect(within(screen.getByRole("dialog", { name: "Cliente" })).getByText("el panel")).toBeInTheDocument();
  });

  it("sin panel no se ofrece «Cliente»", () => {
    render(marco(true, { panel: undefined }));
    expect(screen.queryByRole("button", { name: "Cliente" })).not.toBeInTheDocument();
  });

  it("las vistas se abren en un cajón que se cierra al elegir", () => {
    render(marco(false));
    fireEvent.click(screen.getByRole("button", { name: "Vistas" }));
    const hoja = screen.getByRole("dialog", { name: "Vistas" });
    fireEvent.click(within(hoja).getByRole("button", { name: "Todas" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
