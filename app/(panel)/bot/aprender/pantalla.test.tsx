// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AprenderPanel, Aprendizaje, Material } from "@/lib/aprender";

const acciones = vi.hoisted(() => ({ analizarAction: vi.fn(), agregarAlBotAction: vi.fn(), descartarTemaAction: vi.fn(), recuperarTemaAction: vi.fn(), agregarVariasAction: vi.fn(), leerPaginaAction: vi.fn(), leerArchivoAction: vi.fn(), leerTextoAction: vi.fn(), releerMaterialAction: vi.fn(), quitarMaterialAction: vi.fn(), actualizarRespuestaAction: vi.fn(), mantenerRespuestaAction: vi.fn(), revisarCadaSemanaAction: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("./acciones", () => acciones);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { PantallaAprender } from "./pantalla";

const tema = (id: string, pregunta: string, extra: Partial<Aprendizaje> = {}): Aprendizaje => ({ id, pregunta, tipo: "DATO", respuesta: null, regla: null, estado: "PENDIENTE", casos: 1, casos_despues: 0, ultimo_caso_en: "2026-12-30T12:00:00Z", conversaciones: ["c1"], fuente: null, cita: null, cambio: null, ...extra });
const material = (id: string, extra: Partial<Material> = {}): Material => ({ id, tipo: "ARCHIVO", nombre: `${id}.pdf`, estado: "LISTA", error: null, temas: 3, paginas: 1, recortado: false, leido_en: null, releer: false, revisar: false, revisada_en: null, revision_error: null, ...extra });
const REGLA = { cuando: "quiere cambiar un producto", accion: "PERSONA" as const, texto: "", preguntar: "", equipo: null, activa: true };
const montar = (extra: Partial<AprenderPanel> = {}) =>
  render(<PantallaAprender equipos={{ ruteo: true, equipos: [{ clave: "ventas", nombre: "Ventas" }] }} datos={{ estado: "LISTA", nuevas: 0, pendientes: [], resueltos: [], cambios: [], fuentes: [], informacion: { usados: 0, maximo: 20_000 }, ...extra }} />);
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

  it("manda la página, el archivo o el texto; sin archivo no manda nada", async () => {
    montar();
    await userEvent.type(screen.getByLabelText("Dirección de tu página"), "www.x.com");
    await userEvent.click(screen.getByRole("button", { name: "Leer con IA" }));
    expect(acciones.leerPaginaAction).toHaveBeenCalledWith("", "www.x.com");
    await userEvent.click(screen.getByRole("button", { name: "PDF o TXT" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Leer con IA" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Leer con IA" }));
    expect(screen.getByText("Elegí un archivo PDF o TXT.")).toBeInTheDocument();
    expect(acciones.leerArchivoAction).not.toHaveBeenCalled();
    await userEvent.upload(screen.getByLabelText("Archivo"), new File(["hola"], "info.txt", { type: "text/plain" }));
    await userEvent.click(screen.getByRole("button", { name: "Leer con IA" }));
    expect(((acciones.leerArchivoAction.mock.calls[0] as [string, FormData])[1].get("archivo") as File).name).toBe("info.txt");
  });

  it("cada material dice cómo le fue, y solo se reintenta el que se puede", async () => {
    montar({ fuentes: [material("a"), material("b", { estado: "ERROR", error: "SIN_PRESUPUESTO", releer: true }), material("c", { temas: 0 })] });
    expect(screen.getByText("3 preguntas")).toBeInTheDocument();
    expect(screen.getByText(/No queda presupuesto/)).toBeInTheDocument();
    expect(screen.getByText(/No trajo nada nuevo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Volver a leer a.pdf" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar b.pdf" }));
    expect(acciones.releerMaterialAction).toHaveBeenCalledWith("", "b");
    await userEvent.click(screen.getByRole("button", { name: "Quitar a.pdf" }));
    expect(acciones.quitarMaterialAction).toHaveBeenCalledWith("", "a");
  });

  it("agrega juntas solo las que tienen respuesta, y muestra de dónde salió cada una", async () => {
    montar({ pendientes: [tema("t1", "¿A?", { respuesta: "a", casos: 0, fuente: "info.pdf", cita: "dice a" }), tema("t2", "¿B?", { respuesta: "b" }), tema("t3", "¿C?"), tema("t4", "D", { tipo: "REGLA", regla: REGLA })] });
    expect(tarjeta("¿A?").getByText("De info.pdf")).toBeInTheDocument();
    expect(tarjeta("¿A?").getByText("Dice: «dice a»")).toBeInTheDocument();
    expect(tarjeta("¿A?").queryByText("0 conversaciones")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Agregar las 2 preguntas con respuesta" }));
    expect(acciones.agregarVariasAction).toHaveBeenCalledWith("", ["t1", "t2"]);
  });

  it("un cambio de la página muestra antes y ahora: se actualiza, corregido o no, o se deja", async () => {
    montar({ cambios: [tema("a", "¿Garantía?", { estado: "APLICADO", respuesta: "12 meses", cambio: { respuesta: "18 meses", cita: "ahora 18 meses", en: "2026-12-31T00:00:00Z" } })] });
    const t = tarjeta("Cambio: ¿Garantía?");
    expect(t.getByText("12 meses")).toBeInTheDocument();
    expect(t.getByText("Tu página dice: «ahora 18 meses»")).toBeInTheDocument();
    await userEvent.type(t.getByLabelText("Pasaría a contestar"), " completos");
    await userEvent.click(t.getByRole("button", { name: "Actualizar" }));
    expect(acciones.actualizarRespuestaAction).toHaveBeenCalledWith("", "a", "18 meses completos");
    await waitFor(() => expect(t.getByRole("button", { name: "Dejar como está" })).toBeEnabled());
    await userEvent.click(t.getByRole("button", { name: "Dejar como está" }));
    expect(acciones.mantenerRespuestaAction).toHaveBeenCalledWith("", "a");
  });

  it("si la página ya no lo dice, ofrece quitarlo", async () => {
    montar({ cambios: [tema("a", "¿Garantía?", { estado: "APLICADO", respuesta: "12 meses", cambio: { respuesta: null, cita: null, en: "2026-12-31T00:00:00Z" } })] });
    await userEvent.click(screen.getByRole("button", { name: "Quitar del bot" }));
    expect(acciones.actualizarRespuestaAction).toHaveBeenCalledWith("", "a", null);
  });

  it("la revisión semanal se apaga por página, y no se ofrece en un archivo", async () => {
    montar({ fuentes: [material("a"), material("b", { tipo: "WEB", nombre: "https://x.com/", revisar: true, revision_error: "NO_SE_PUDO_LEER" })] });
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.getByText(/no pudimos leer la página/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch"));
    expect(acciones.revisarCadaSemanaAction).toHaveBeenCalledWith("", "b", false);
  });

  it("mientras lee un material también vuelve a mirar", () => {
    vi.useFakeTimers();
    try {
      montar({ fuentes: [material("a", { estado: "LEYENDO" })] });
      act(() => void vi.advanceTimersByTime(4_000));
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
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
