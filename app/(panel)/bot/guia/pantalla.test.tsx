// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Guia, GuiaDeVenta } from "@/lib/guia-venta";

const acciones = vi.hoisted(() => ({
  activarGuiaDeVentaAction: vi.fn(),
  guardarAjustesDeGuiaAction: vi.fn(),
  activarCategoriaAction: vi.fn(),
  guardarGuiaAction: vi.fn(),
  aceptarSugerenciaAction: vi.fn(),
  descartarSugerenciaAction: vi.fn(),
  sugerirGuiaAction: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("./acciones", () => acciones);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { PantallaGuia } from "./pantalla";

const g = (clave: string, nombre: string, extra: Partial<Guia> = {}): Guia => ({ clave, nombre, cantidad: 4, preguntas: [], priorizar: "RELEVANCIA", consejo: null, activa: false, origen: null, sugerida: null, actualizada_en: null, ...extra });
const DATOS: GuiaDeVenta = {
  activa: false,
  estado: "LISTA",
  ajustes: { max_opciones: 3, preguntar_antes: true, max_preguntas: 2 },
  general: g("general", "General", { cantidad: null }),
  categorias: [
    g("1", "Calzado", { activa: true, origen: "PERSONA", preguntas: ["¿Para qué lo vas a usar?"], priorizar: "MAS_VENDIDO" }),
    g("2", "Electrónica"),
    g("3", "Juguetes", { sugerida: { preguntas: ["¿Qué edad tiene?"], consejo: "Preguntá la edad." } }),
  ],
};
const montar = (extra: Partial<GuiaDeVenta> = {}) => render(<PantallaGuia guia={{ ...DATOS, ...extra }} />);
const tarjeta = (nombre: string) => within(screen.getByRole("article", { name: nombre }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(acciones).forEach((a) => a.mockResolvedValue({ hecho: "Listo." }));
});

describe("pantalla de la guía de venta", () => {
  it("muestra qué pregunta, qué prioriza y qué hace el bot sin configurar", () => {
    montar({ activa: true });
    expect(tarjeta("Calzado").getByText("¿Para qué lo vas a usar?")).toBeInTheDocument();
    expect(tarjeta("Calzado").getByText("Lo más vendido")).toBeInTheDocument();
    expect(tarjeta("Calzado").getByText("Editada por tu equipo")).toBeInTheDocument();
    expect(tarjeta("Electrónica").getByText("Sin configurar: el bot sigue como siempre, sin guía.")).toBeInTheDocument();
  });
  it("con la general encendida, una sin configurar la usa", () => {
    montar({ activa: true, general: g("general", "General", { activa: true, origen: "PERSONA" }) });
    expect(tarjeta("Electrónica").getByText("Sin configurar: el bot usa la guía general.")).toBeInTheDocument();
  });
  it("el interruptor general arranca apagado y se enciende", async () => {
    montar();
    const interruptor = screen.getByRole("switch", { name: "Usar la guía de venta" });
    expect(interruptor).not.toBeChecked();
    await userEvent.click(interruptor);
    expect(acciones.activarGuiaDeVentaAction).toHaveBeenCalledWith("", true);
  });
  it("guarda los ajustes", async () => {
    montar();
    await userEvent.click(screen.getByRole("switch", { name: "Preguntar antes de ofrecer" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar ajustes" }));
    expect(acciones.guardarAjustesDeGuiaAction).toHaveBeenCalledWith("", { max_opciones: 3, preguntar_antes: false, max_preguntas: 2 });
  });
  it("apaga una categoría", async () => {
    montar();
    await userEvent.click(tarjeta("Calzado").getByRole("switch"));
    expect(acciones.activarCategoriaAction).toHaveBeenCalledWith("", "1", false);
  });
  it("busca sin acentos y filtra por estado", async () => {
    montar();
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar categorías" }), "electronica");
    expect(screen.queryByRole("article", { name: "Calzado" })).toBeNull();
    expect(screen.getByRole("article", { name: "Electrónica" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Con borrador/ }));
    expect(screen.getByText("Ninguna categoría coincide.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver todas" }));
    expect(screen.getByRole("article", { name: "Calzado" })).toBeInTheDocument();
  });
  it("el borrador se ve junto a lo actual y se acepta o descarta", async () => {
    montar();
    const t = tarjeta("Juguetes");
    expect(t.getByText("La IA preparó una sugerencia. El bot no la usa hasta que la aceptes.")).toBeInTheDocument();
    expect(t.getByText("Lo que tenés hoy")).toBeInTheDocument();
    expect(t.getByText("¿Qué edad tiene?")).toBeInTheDocument();
    await userEvent.click(t.getByRole("button", { name: "Usar esta sugerencia" }));
    expect(acciones.aceptarSugerenciaAction).toHaveBeenCalledWith("", "3");
    await waitFor(() => expect(t.getByRole("button", { name: "Descartar" })).toBeEnabled());
    await userEvent.click(t.getByRole("button", { name: "Descartar" }));
    expect(acciones.descartarSugerenciaAction).toHaveBeenCalledWith("", "3");
  });
  it("editar antes de usar guarda desde el borrador; sin cambios es aceptarlo", async () => {
    montar();
    const t = tarjeta("Juguetes");
    await userEvent.click(t.getByRole("button", { name: "Editar antes de usar" }));
    await userEvent.click(t.getByRole("button", { name: "Guardar y usar" }));
    expect(acciones.aceptarSugerenciaAction).toHaveBeenCalledWith("", "3");
    await userEvent.click(await t.findByRole("button", { name: "Editar antes de usar" }));
    await userEvent.type(t.getByLabelText("Pregunta 1"), " ¿Sí?");
    await userEvent.click(t.getByRole("button", { name: "Guardar y usar" }));
    expect(acciones.guardarGuiaAction).toHaveBeenCalledWith("", "3", { preguntas: ["¿Qué edad tiene? ¿Sí?"], priorizar: "RELEVANCIA", consejo: "Preguntá la edad." }, true);
  });
  it("edita en el lugar con teclado, muestra el error del campo y Escape cancela devolviendo el foco", async () => {
    acciones.guardarGuiaAction.mockResolvedValueOnce({ error: "No puede tener precios.", campo: "preguntas.0" });
    montar();
    const t = tarjeta("Calzado");
    await userEvent.click(t.getByRole("button", { name: "Editar Calzado" }));
    expect(t.getByLabelText("Pregunta 1")).toHaveFocus();
    await userEvent.click(t.getByRole("button", { name: "Agregar pregunta" }));
    await userEvent.type(t.getByLabelText("Pregunta 2"), "¿Qué talle?");
    await userEvent.click(t.getByRole("button", { name: "Subir pregunta 2" }));
    await userEvent.click(t.getByRole("radio", { name: /Lo que está en oferta/ }));
    await userEvent.click(t.getByRole("button", { name: "Guardar" }));
    expect(acciones.guardarGuiaAction).toHaveBeenCalledWith("", "1", { preguntas: ["¿Qué talle?", "¿Para qué lo vas a usar?"], priorizar: "OFERTA", consejo: null }, false);
    expect(await t.findByText("No puede tener precios.")).toBeInTheDocument();
    await userEvent.type(t.getByLabelText("Pregunta 1"), "{Escape}");
    expect(t.getByRole("button", { name: "Editar Calzado" })).toHaveFocus();
  });
  it("sugiere para una o para las que faltan, y muestra el 429", async () => {
    acciones.sugerirGuiaAction.mockResolvedValueOnce({ error: "Ya pediste sugerencias hace poco." });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Sugerir con IA las que faltan" }));
    expect(acciones.sugerirGuiaAction).toHaveBeenCalledWith("");
    expect(await screen.findByText("Ya pediste sugerencias hace poco.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sugerir con IA para Electrónica" }));
    expect(acciones.sugerirGuiaAction).toHaveBeenCalledWith("", "2");
  });
  it.each([
    ["SUGIRIENDO", /está armando las sugerencias/, false],
    ["SIN_TIENDA", /tienda del ERP vinculada/, false],
    ["SIN_PRESUPUESTO", /No queda presupuesto de IA/, true],
    ["NO_DISPONIBLE", /no pudimos consultar tu catálogo/, false],
  ] as const)("estado %s", (estado, texto, sugiere) => {
    montar({ estado });
    expect(screen.getByText(texto)).toBeInTheDocument();
    const boton = screen.getByRole("button", { name: "Sugerir con IA las que faltan" });
    expect(boton.hasAttribute("disabled")).toBe(!sugiere);
  });
  it("mientras sugiere vuelve a mirar solo", () => {
    vi.useFakeTimers();
    montar({ estado: "SUGIRIENDO" });
    vi.advanceTimersByTime(5_000);
    expect(refresh).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it("sin categorías lo explica, y con muchas muestra de a 20", async () => {
    const { unmount } = montar({ categorias: [] });
    expect(screen.getByText("Todavía no hay categorías para mostrar.")).toBeInTheDocument();
    unmount();
    montar({ categorias: Array.from({ length: 25 }, (_, i) => g(String(i), `Cat ${i}`)) });
    expect(screen.queryByRole("article", { name: "Cat 24" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mostrar más (5)" }));
    expect(screen.getByRole("article", { name: "Cat 24" })).toBeInTheDocument();
  });
});
