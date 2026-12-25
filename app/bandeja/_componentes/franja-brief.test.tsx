// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BriefPublico } from "@/lib/bandeja/tipos";
import { FranjaBrief } from "./franja-brief";

const brief = (x: Partial<BriefPublico> = {}): BriefPublico => ({
  estado: "LISTO",
  motivo: "Pidió hablar con una persona",
  nota: "Quiere llevar todo junto.",
  resumen: "Pide un precio mejor por cantidad.",
  proxima_accion: "Confirmar el descuento",
  generado_en: "2026-12-01T10:00:00.000Z",
  desactualizado: false,
  ...x,
});
const sinIa = (estado: BriefPublico["estado"]) => brief({ estado, resumen: null, proxima_accion: null, generado_en: null });
const angosto = (si: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: si && q.includes("max-width"), media: q }));
const cabecera = () => screen.getByRole("button", { name: /Lo que tenés que saber/ });

beforeEach(() => {
  localStorage.clear();
  angosto(false);
});

describe("FranjaBrief", () => {
  it("a la vista, el resumen y la próxima acción escritos por la IA; motivo y nota, en «Ver detalle»", () => {
    const onUsar = vi.fn();
    render(<FranjaBrief brief={brief()} preparando={false} onUsar={onUsar} />);
    for (const t of ["Pide un precio mejor por cantidad.", "Confirmar el descuento", /Escrito por IA/]) expect(screen.getByText(t)).toBeInTheDocument();
    for (const t of [/Pidió hablar con una persona/, "Quiere llevar todo junto."]) expect(screen.queryByText(t)).toBeNull();
    expect(screen.getByText("Confirmar el descuento").closest("p")).toHaveClass("line-clamp-2");
    const ver = screen.getByRole("button", { name: "Ver detalle" });
    expect(ver).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(ver);
    expect(ver).toHaveAttribute("aria-expanded", "true");
    expect(ver).toHaveAccessibleName("Ocultar detalle");
    for (const t of [/Pidió hablar con una persona/, "Quiere llevar todo junto."]) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText("Confirmar el descuento").closest("p")).not.toHaveClass("line-clamp-2");
    fireEvent.click(screen.getByRole("button", { name: "Usar en la respuesta" }));
    expect(onUsar).toHaveBeenCalledWith("Confirmar el descuento");
  });

  it("la nota del bot no repite el motivo ni muestra nombres internos", () => {
    render(<FranjaBrief brief={brief({ motivo: "el cliente pidió hablar con una persona", nota: "Derivada por el bot: el cliente pidió hablar con una persona.\nResumen: Quiere otro talle.\nConsultas del bot: derivar_a_humano (ok)" })} preparando={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }));
    expect(screen.getAllByText(/pidió hablar con una persona/)).toHaveLength(1);
    expect(screen.getByText("Resumen: Quiere otro talle.")).toBeInTheDocument();
    expect(screen.queryByText(/derivar_a_humano/)).toBeNull();
  });

  it("sin derivación no hay franja", () => {
    const { container } = render(<FranjaBrief brief={null} preparando={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(["SIN_TECHO", "FALLIDO", "DESACTIVADO"] as const)("%s muestra solo el motivo, y la nota en el detalle, sin texto de error ni marca de IA", (estado) => {
    render(<FranjaBrief brief={sinIa(estado)} preparando={false} onUsar={vi.fn()} />);
    expect(screen.getByText(/Pidió hablar con una persona/)).toBeInTheDocument();
    expect(screen.queryByText("Quiere llevar todo junto.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }));
    expect(screen.getByText("Quiere llevar todo junto.")).toBeInTheDocument();
    expect(screen.queryByText(/IA|resumen|Próxima acción/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Usar en la respuesta" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("mientras se prepara lo dice, con el motivo ya a la vista", () => {
    render(<FranjaBrief brief={sinIa("PENDIENTE")} preparando />);
    expect(screen.getByText("Preparando el resumen…")).toBeInTheDocument();
    expect(screen.getByText(/Pidió hablar con una persona/)).toBeInTheDocument();
  });

  it("desactualizado: dice que se actualiza o, si nadie lo pidió, ofrece hacerlo", () => {
    const onActualizar = vi.fn();
    const { rerender } = render(<FranjaBrief brief={brief({ desactualizado: true })} preparando onActualizar={onActualizar} />);
    expect(screen.getByText("Hay mensajes nuevos: actualizando…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actualizar" })).toBeNull();
    rerender(<FranjaBrief brief={brief({ desactualizado: true })} preparando={false} onActualizar={onActualizar} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(onActualizar).toHaveBeenCalled();
  });

  it("quien solo puede leer la ve, sin acciones", () => {
    render(<FranjaBrief brief={brief({ desactualizado: true })} preparando={false} />);
    expect(screen.getByText("Confirmar el descuento")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toEqual([cabecera(), screen.getByRole("button", { name: "Ver detalle" })]);
  });

  it("plegada deja la próxima acción en una línea, y se recuerda en las demás", () => {
    const { unmount } = render(<FranjaBrief brief={brief()} preparando={false} />);
    expect(cabecera()).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(cabecera());
    expect(cabecera()).toHaveAttribute("aria-expanded", "false");
    expect(cabecera()).toHaveTextContent("Confirmar el descuento");
    expect(screen.queryByText("Pide un precio mejor por cantidad.")).toBeNull();
    unmount();
    render(<FranjaBrief brief={brief({ proxima_accion: "Otra" })} preparando={false} />);
    expect(cabecera()).toHaveAttribute("aria-expanded", "false");
  });

  it("en el celular arranca plegada, y si la persona la abre se respeta", () => {
    angosto(true);
    render(<FranjaBrief brief={brief()} preparando={false} />);
    expect(cabecera()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(cabecera());
    expect(cabecera()).toHaveAttribute("aria-expanded", "true");
  });

  it("con el almacenamiento bloqueado igual se pliega", () => {
    const leer = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const guardar = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    render(<FranjaBrief brief={brief()} preparando={false} />);
    fireEvent.click(cabecera());
    expect(cabecera()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(cabecera());
    leer.mockRestore();
    guardar.mockRestore();
  });

  it("sin próxima acción, plegada muestra el resumen; sin resumen, el motivo", () => {
    localStorage.setItem("bandeja:franja", "plegada");
    const { rerender } = render(<FranjaBrief brief={brief({ proxima_accion: null })} preparando={false} />);
    expect(cabecera()).toHaveTextContent("Pide un precio mejor por cantidad.");
    rerender(<FranjaBrief brief={sinIa("FALLIDO")} preparando={false} />);
    expect(cabecera()).toHaveTextContent("Pidió hablar con una persona");
  });
});
