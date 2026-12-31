// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { armarCuerpoBot } from "@/lib/bot-cuerpo";
import type { BotDelPanel } from "@/lib/panel";
import { charlaDeEjemplo, type PersonalidadDelBot, saludoSugerido } from "@/lib/personalidad-bot";
import { FormularioBot } from "./formulario-bot";

const P: PersonalidadDelBot = { nombre: "", trato: null, largo: "NORMAL", emojis: "LIBRE", saludo: "", despedida: "" };
const BOT = { activo: true, rubro: "OTRO", instrucciones: "Tratá siempre al cliente de usted.\nSé amable", informacion: "", horario: {}, herramientas: [], herramientas_disponibles: [], erp_vinculado: false } as BotDelPanel;
const montar = (personalidad?: PersonalidadDelBot) => render(<FormularioBot bot={{ ...BOT, ...(personalidad ? { personalidad } : {}) }} plantillas={{}} pagos={null} avisoSinErp={null} guardar={vi.fn().mockResolvedValue({})} probar={vi.fn()} />);
const cuerpo = () => (armarCuerpoBot(new FormData(document.querySelector("form")!)) as { cuerpo: { personalidad?: PersonalidadDelBot } }).cuerpo.personalidad;
const ejemplo = () => within(screen.getByRole("group", { name: "Ejemplo de charla" }));

describe("personalidad del bot", () => {
  it("arranca con el trato de las instrucciones, el ejemplo cambia al escribir y todo viaja al guardar", () => {
    montar(P);
    expect(cuerpo()).toEqual({ ...P, trato: "USTED" });
    fireEvent.change(screen.getByLabelText("Nombre del bot"), { target: { value: "Sofi" } });
    fireEvent.click(screen.getByRole("button", { name: "Usar el ejemplo de saludo" }));
    expect(screen.getByLabelText("Saludo")).toHaveValue("¡Hola! Soy Sofi, asistente virtual. Gracias por escribirnos.");
    expect(ejemplo().getByText(/Soy Sofi, asistente virtual/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Despedida"), { target: { value: "Hasta pronto" } });
    expect(ejemplo().getByText("Hasta pronto")).toBeInTheDocument();
    expect(cuerpo()).toMatchObject({ nombre: "Sofi", despedida: "Hasta pronto" });
  });

  it("con una API que no la manda, ni se muestra ni viaja", () => {
    montar();
    expect(screen.queryByText("Personalidad")).toBeNull();
    expect(cuerpo()).toBeUndefined();
  });

  it("avisa si pide no usar emojis y sus frases los llevan; el ejemplo sale sin ellos", () => {
    montar({ ...P, emojis: "NO", saludo: "¡Hola! 👋" });
    expect(screen.getByText(/no se van a mandar/)).toBeInTheDocument();
    expect(ejemplo().queryByText(/👋/)).toBeNull();
  });

  it("el ejemplo respeta largo, trato y emojis", () => {
    const bot = (p: Partial<PersonalidadDelBot>) => charlaDeEjemplo({ ...P, ...p })[1].texto;
    expect(bot({ largo: "BREVE" })).toBe("¡Hola! Sí, hacemos envíos.");
    expect(bot({ trato: "TU" })).toContain("Si quieres, te digo");
    expect(bot({ trato: "USTED", largo: "DETALLADO" })).toContain("puede retirarlo");
    expect(bot({ emojis: "VARIOS" })).toContain("🚚");
    expect(bot({ emojis: "POCOS", saludo: "Hola 👋" })).not.toContain("🚚");
    expect(saludoSugerido({ nombre: "" })).toBe("¡Hola! Gracias por escribirnos.");
  });
});
