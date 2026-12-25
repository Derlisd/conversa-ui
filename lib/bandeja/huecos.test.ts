import { describe, expect, it } from "vitest";
import { avisoDeHuecos, huecosDe } from "./huecos";

const leidos = (texto: string, deIa = false) => huecosDe(texto, deIa).map((h) => [texto.slice(h.inicio, h.fin), h.falta]);

describe("huecosDe", () => {
  it.each([
    ["Llega en [confirmar: plazo de entrega].", [["[confirmar: plazo de entrega]", "plazo de entrega"]]],
    ["Llega [ confirmar:\nplazo ]", [["[ confirmar:\nplazo ]", "plazo"]]],
    ["Va el [Confirmar : talle [S/M]], ¿dale?", [["[Confirmar : talle [S/M]]", "talle [S/M]"]]],
    ["Llega en [confirmar: plazo", [["[confirmar: plazo", "plazo"]]],
    ["Llega en [confirmar: plazo\nGracias", [["[confirmar: plazo", "plazo"]]],
    ["Va [confirmar: talle [S/M] y listo", [["[confirmar: talle [S/M] y listo", "talle [S/M] y listo"]]],
    ["[confirmar: plazo y [confirmar: precio]", [["[confirmar: plazo y ", "plazo y"], ["[confirmar: precio]", "precio"]]],
    ["Falta [confirmar:]", [["[confirmar:]", null]]],
  ])("con dos puntos, siempre: «%s»", (texto, huecos) => {
    expect(leidos(texto)).toEqual(huecos);
    expect(leidos(texto, true)).toEqual(huecos);
  });

  it.each([
    ["Llega en [confirmar plazo] y sale [Confirmar  precio  final]", [["[confirmar plazo]", "plazo"], ["[Confirmar  precio  final]", "precio final"]]],
    ["Respondé [CONFIRMAR]", [["[CONFIRMAR]", null]]],
    ["Llega en [confirmar plazo", [["[confirmar plazo", "plazo"]]],
  ])("sin dos puntos, solo si lo escribió la IA: «%s»", (texto, huecos) => {
    expect(leidos(texto)).toEqual([]);
    expect(leidos(texto, true)).toEqual(huecos);
  });

  it.each(["Talle [M] o [L]", "[confirmaremos mañana]", "[confirmará él]", "confirmar: el plazo", "[sin confirmar]"])("«%s» no es un hueco", (texto) => {
    expect(leidos(texto, true)).toEqual([]);
  });

  it("el aviso dice qué falta, una vez cada cosa", () => {
    expect(avisoDeHuecos(huecosDe("[confirmar: plazo] [confirmar: plazo] [confirmar]", true))).toBe("Todavía no se puede enviar. Falta completar: plazo, el dato marcado con [confirmar].");
  });
});
