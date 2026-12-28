// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import { Paleta } from "./paleta";

vi.mock("@/lib/bandeja/cliente", () => ({ pedir: vi.fn() }));
afterEach(cleanup);

it("de una persona con los datos borrados no ofrece acciones", () => {
  const detalle = {
    estado: "CERRADA",
    contacto: { id: "p", nombre: null, telefono_e164: null, borrado: true },
    permisos: { puede_responder: true, puede_escribir: true, puede_reabrir: true },
    ventana: null,
    canal: { capacidades: {} },
  } as unknown as DetalleConversacion;
  render(<Paleta abierta onCambio={vi.fn()} yo="u" soloLectura={false} detalle={detalle} vistas={[]} onAbrir={vi.fn()} onPestania={vi.fn()} onVista={vi.fn()} onAccion={vi.fn()} onAtajo={vi.fn()} />);
  expect(screen.getByText("Atajos de teclado")).toBeInTheDocument();
  expect(screen.queryByText("Esta conversación")).toBeNull();
});
