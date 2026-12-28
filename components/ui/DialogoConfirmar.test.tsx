// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DialogoConfirmar } from "./DialogoConfirmar";

const base = { abierto: true, titulo: "Título", mensaje: "Mensaje", textoConfirmar: "Confirmar", onConfirmar: vi.fn(), onCerrar: vi.fn() };

describe("DialogoConfirmar", () => {
  it("en una pantalla baja se desplaza en vez de cortarse", () => {
    render(<DialogoConfirmar {...base} onConfirmar={() => {}} />);
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-y-auto");
  });

  it("sin error ni bloqueo se comporta como siempre", async () => {
    const onConfirmar = vi.fn();
    render(<DialogoConfirmar {...base} onConfirmar={onConfirmar} />);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(onConfirmar).toHaveBeenCalledWith("");
  });
  it("el error se muestra fuera de la descripción y deja confirmar de nuevo", async () => {
    const onConfirmar = vi.fn();
    render(<DialogoConfirmar {...base} onConfirmar={onConfirmar} error="Falló el servidor" />);
    const texto = screen.getByText("Falló el servidor");
    expect(screen.getByText("Mensaje").contains(texto)).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });
  it("confirmarBloqueado deshabilita el botón y no confirma", async () => {
    const onConfirmar = vi.fn();
    render(<DialogoConfirmar {...base} onConfirmar={onConfirmar} error="No se puede" confirmarBloqueado />);
    const boton = screen.getByRole("button", { name: "Confirmar" });
    expect(boton).toBeDisabled();
    await userEvent.click(boton);
    expect(onConfirmar).not.toHaveBeenCalled();
  });
  describe("escribir", () => {
    it("sin escribir no hay campo para tipear", () => {
      render(<DialogoConfirmar {...base} />);
      expect(screen.queryByRole("textbox")).toBeNull();
    });
    it("el botón queda deshabilitado hasta escribir el valor exacto (solo recorta espacios)", async () => {
      const onConfirmar = vi.fn();
      render(<DialogoConfirmar {...base} onConfirmar={onConfirmar} escribir={{ valor: "ACME", etiqueta: "Escribí el nombre" }} />);
      const boton = screen.getByRole("button", { name: "Confirmar" });
      const campo = screen.getByLabelText("Escribí el nombre");
      expect(boton).toBeDisabled();
      await userEvent.type(campo, "AC");
      expect(boton).toBeDisabled();
      await userEvent.clear(campo);
      await userEvent.type(campo, "acme");
      expect(boton).toBeDisabled();
      await userEvent.clear(campo);
      await userEvent.type(campo, "ACME ");
      expect(boton).toBeEnabled();
      await userEvent.click(boton);
      expect(onConfirmar).toHaveBeenCalledTimes(1);
    });
    it("Enter con el texto incorrecto no confirma", async () => {
      const onConfirmar = vi.fn();
      render(<DialogoConfirmar {...base} onConfirmar={onConfirmar} escribir={{ valor: "ACME" }} />);
      await userEvent.type(screen.getByRole("textbox"), "acme{Enter}");
      expect(onConfirmar).not.toHaveBeenCalled();
    });
  });
});
