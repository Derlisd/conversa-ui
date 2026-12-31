// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AprenderPanel, Aprendizaje } from "@/lib/aprender";

const acciones = vi.hoisted(() => ({ analizarAction: vi.fn(), agregarAlBotAction: vi.fn(), descartarTemaAction: vi.fn(), recuperarTemaAction: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("./acciones", () => acciones);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { PantallaAprender } from "./pantalla";

const tema = (id: string, pregunta: string, extra: Partial<Aprendizaje> = {}): Aprendizaje => ({ id, pregunta, tipo: "DATO", respuesta: null, regla: null, estado: "PENDIENTE", casos: 1, casos_despues: 0, ultimo_caso_en: "2026-12-30T12:00:00Z", conversaciones: ["c1"], ...extra });
const REGLA = { cuando: "quiere cambiar un producto", accion: "PERSONA" as const, texto: "", preguntar: "", equipo: null, activa: true };
const montar = (extra: Partial<AprenderPanel> = {}) =>
  render(<PantallaAprender equipos={{ ruteo: true, equipos: [{ clave: "ventas", nombre: "Ventas" }] }} datos={{ estado: "LISTA", nuevas: 0, pendientes: [], resueltos: [], ...extra }} />);
const tarjeta = (nombre: string) => within(screen.getByRole("article", { name: nombre }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(acciones).forEach((a) => a.mockResolvedValue({ hecho: "Listo." }));
});

describe("lo que el bot no supo", () => {
  it("con conversaciones nuevas se puede revisar; sin nuevas, no", async () => {
    const { unmount } = montar({ nuevas: 3 });
    expect(screen.getByText("3 conversaciones")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Revisar con IA" }));
    expect(acciones.analizarAction).toHaveBeenCalledWith("");
    unmount();
    montar();
    expect(screen.getByRole("button", { name: "Revisar con IA" })).toBeDisabled();
  });

  it("la respuesta del equipo viene escrita y se agrega con un clic", async () => {
    montar({ pendientes: [tema("t1", "¿Hacen envíos?", { respuesta: "Sí, a todo el país.", casos: 4 })] });
    expect(tarjeta("¿Hacen envíos?").getByText("4 conversaciones")).toBeInTheDocument();
    await userEvent.click(tarjeta("¿Hacen envíos?").getByRole("button", { name: "Agregar al bot" }));
    expect(acciones.agregarAlBotAction).toHaveBeenCalledWith("", "t1", { tipo: "DATO", pregunta: "¿Hacen envíos?", respuesta: "Sí, a todo el país." });
  });

  it("sin respuesta pide escribirla y no agrega nada", async () => {
    montar({ pendientes: [tema("t1", "¿Tienen garantía?")] });
    await userEvent.click(screen.getByRole("button", { name: "Agregar al bot" }));
    expect(screen.getByText(/Escribí la respuesta/)).toBeInTheDocument();
    expect(acciones.agregarAlBotAction).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Respuesta"), "Un año");
    await userEvent.click(screen.getByRole("button", { name: "Agregar al bot" }));
    expect(acciones.agregarAlBotAction).toHaveBeenCalledWith("", "t1", { tipo: "DATO", pregunta: "¿Tienen garantía?", respuesta: "Un año" });
  });

  it("una regla sugerida se agrega como regla; se puede descartar", async () => {
    montar({ pendientes: [tema("t1", "Cambios", { tipo: "REGLA", regla: REGLA })] });
    await userEvent.click(screen.getByRole("button", { name: "Agregar al bot" }));
    expect(acciones.agregarAlBotAction).toHaveBeenCalledWith("", "t1", { tipo: "REGLA", regla: REGLA });
    // Los botones quedan apagados hasta que termina.
    await waitFor(() => expect(screen.getByRole("button", { name: "Descartar" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(acciones.descartarTemaAction).toHaveBeenCalledWith("", "t1");
  });

  it("avisa si lo agregado volvió a pasar, salvo que la regla sea pasarlo a una persona", async () => {
    montar({ resueltos: [tema("a", "¿Horario?", { estado: "APLICADO", casos_despues: 2 }), tema("b", "Cambios", { estado: "APLICADO", tipo: "REGLA", regla: REGLA, casos_despues: 5 }), tema("c", "¿Precio?", { estado: "DESCARTADO" })] });
    await userEvent.click(screen.getByText("Ya resueltos (3)"));
    expect(screen.getAllByText(/Volvió a pasar/)).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Recuperar: ¿Precio?" }));
    expect(acciones.recuperarTemaAction).toHaveBeenCalledWith("", "c");
  });

  it("mientras revisa vuelve a mirar solo, y deja de hacerlo al irse", () => {
    vi.useFakeTimers();
    try {
      const { unmount } = montar({ estado: "ANALIZANDO", nuevas: 2 });
      act(() => void vi.advanceTimersByTime(4_000));
      expect(refresh).toHaveBeenCalledTimes(1);
      unmount();
      vi.advanceTimersByTime(20_000);
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
