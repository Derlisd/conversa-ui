import { describe, expect, it } from "vitest";
import { avisoDeHuecos, huecosDe } from "./huecos";

describe("huecosDe", () => {
  it.each([
    ["Llega en [confirmar: plazo de entrega].", ["plazo de entrega"]],
    ["Llega en [confirmar plazo] y sale [Confirmar: precio  final]", ["plazo", "precio final"]],
    ["Sale [confirmar]", [null]],
    ["Llega [ confirmar:\nplazo ]", ["plazo"]],
  ])("%s", (texto, falta) => {
    const huecos = huecosDe(texto);
    expect(huecos.map((h) => h.falta)).toEqual(falta);
    for (const h of huecos) expect(texto.slice(h.inicio, h.fin)).toMatch(/^\[[^\]]*\]$/);
  });

  it.each(["Talle [M] o [L]", "[confirmaremos mañana]", "[confirmará él]", "confirmar: el plazo", "[sin confirmar]", "[confirmar: sin cerrar"])("«%s» no es un hueco", (texto) => {
    expect(huecosDe(texto)).toEqual([]);
  });

  it("el aviso dice qué falta, una vez cada cosa", () => {
    expect(avisoDeHuecos(huecosDe("[confirmar: plazo] [confirmar: plazo] [confirmar]"))).toBe("Todavía no se puede enviar. Falta completar: plazo, el dato marcado con [confirmar].");
  });
});
