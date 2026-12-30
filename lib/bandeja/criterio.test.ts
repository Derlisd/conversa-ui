import { describe, expect, it } from "vitest";
import { frasesDeCriterio } from "./criterio";
import type { CriterioBot } from "./tipos";

const C: CriterioBot = { busco: "zapatillas", necesita: "para correr", precio_min: null, precio_max: 400000, moneda: "PYG", encontrados: 14, mostrados: 3, guia: "Calzado", priorizo: "MAS_VENDIDO" };

describe("el criterio dicho en frases", () => {
  it("con todos los datos", () => {
    expect(frasesDeCriterio(C)).toEqual([
      "Buscó «zapatillas».",
      "El cliente dijo que necesita: «para correr».",
      "Presupuesto: hasta Gs. 400.000.",
      "Había 14 opciones y mostró 3.",
      "Usó la guía «Calzado».",
      "Puso primero lo más vendido.",
    ]);
  });
  it("sin búsqueda, sin guía y sin prioridad conocida", () => {
    expect(frasesDeCriterio({ ...C, busco: null, necesita: null, precio_max: null, moneda: null, encontrados: 0, mostrados: 0, guia: null, priorizo: "OTRA" })).toEqual([
      "Miró las opciones de la tienda sin un producto concreto.",
      "No encontró opciones.",
      "No usó ninguna guía de venta.",
    ]);
  });
  it("presupuesto en rango o desde, en dólares, y el singular", () => {
    expect(frasesDeCriterio({ ...C, precio_min: 1000, precio_max: 1500.5, moneda: "USD" })).toContain("Presupuesto: entre US$ 1.000 y US$ 1.500,5.");
    expect(frasesDeCriterio({ ...C, precio_min: 5000, precio_max: null })).toContain("Presupuesto: desde Gs. 5.000.");
    expect(frasesDeCriterio({ ...C, encontrados: 1, mostrados: 1 })).toContain("Había 1 opción y la mostró.");
    expect(frasesDeCriterio({ ...C, mostrados: 0 })).toContain("Había 14 opciones y todavía no mostró ninguna.");
    expect(frasesDeCriterio({ ...C, priorizo: "relevancia" })).toContain("Puso primero lo que mejor coincide.");
  });
});
