import { describe, expect, it } from "vitest";
import { FILTROS, ajustesValidos, errorDeCampo, limpiarCambio, plano, validarCambio, type Guia } from "./guia-venta";

const g = (extra: Partial<Guia>): Guia => ({ clave: "1", nombre: "Calzado", cantidad: 3, preguntas: [], priorizar: "RELEVANCIA", consejo: null, activa: false, origen: null, sugerida: null, actualizada_en: null, ...extra });
const cuales = (guia: Guia) => FILTROS.filter((f) => f.pasa(guia)).map((f) => f.valor);

describe("guía de venta", () => {
  it("cada estado cae en su filtro", () => {
    expect(cuales(g({}))).toEqual(["todas", "sin_configurar"]);
    expect(cuales(g({ activa: true, origen: "PERSONA" }))).toEqual(["todas", "encendidas"]);
    expect(cuales(g({ origen: "IA" }))).toEqual(["todas", "apagadas"]);
    expect(cuales(g({ sugerida: { preguntas: [], consejo: null } }))).toEqual(["todas", "sin_configurar", "borrador"]);
  });
  it("limpia y valida lo cargado", () => {
    expect(limpiarCambio({ preguntas: [" a? ", "", "  "], priorizar: "OFERTA", consejo: "  " })).toEqual({ preguntas: ["a?"], priorizar: "OFERTA", consejo: null });
    expect(validarCambio({ preguntas: [], priorizar: "OFERTA", consejo: null })).toBeNull();
    const mal = validarCambio({ preguntas: ["x".repeat(121)], priorizar: "NADA" as never, consejo: "c".repeat(301) })!;
    expect(mal.preguntas?.[0]).toContain("120");
    expect(mal.consejo).toContain("300");
    expect(mal.priorizar).toBeDefined();
    expect(validarCambio({ preguntas: ["a", "b", "c", "d"], priorizar: "OFERTA", consejo: null })?.general).toContain("3");
  });
  it("valida los ajustes", () => {
    expect(ajustesValidos({ max_opciones: 5, preguntar_antes: false, max_preguntas: 3 })).toBe(true);
    expect(ajustesValidos({ max_opciones: 6, preguntar_antes: false, max_preguntas: 1 })).toBe(false);
    expect(ajustesValidos({ max_opciones: 1, preguntar_antes: true, max_preguntas: 0 })).toBe(false);
  });
  it("pone el error de la API en su campo", () => {
    expect(errorDeCampo("preguntas.1", "m")).toEqual({ preguntas: { 1: "m" } });
    expect(errorDeCampo("preguntas[2]", "m")).toEqual({ preguntas: { 2: "m" } });
    expect(errorDeCampo("preguntas", "m")).toEqual({ general: "m" });
    expect(errorDeCampo("consejo", "m")).toEqual({ consejo: "m" });
    expect(errorDeCampo(undefined, "m")).toEqual({ general: "m" });
  });
  it("busca sin mayúsculas ni acentos", () => expect(plano("Calefacción")).toBe("calefaccion"));
});
