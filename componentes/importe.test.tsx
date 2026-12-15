import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Importe, textoImporte, textoImportes } from "./importe";

const usd = (importe: string | null, sin_dato = 0) => ({ importe, moneda: "USD", sin_dato });

describe("Importe: el único lugar que da formato al dinero", () => {
  it("nulo es «Sin dato» y nunca un cero", () => {
    expect(textoImporte(usd(null, 4))).toBe("Sin dato");
    expect(textoImporte(usd(null))).toBe("Sin dato");
    expect(textoImporte(usd(null))).not.toMatch(/0/);
  });
  it("parcial suma lo conocido y cuenta lo que falta", () => {
    expect(textoImporte(usd("1.2", 3))).toBe("US$ 1,20 + 3 sin dato");
    expect(textoImporte(usd("1.2", 1))).toBe("US$ 1,20 + 1 sin dato");
  });
  it("cero conocido es «Sin costo»", () => {
    expect(textoImporte(usd("0"))).toBe("Sin costo");
    expect(textoImporte(usd("0.00000000"))).toBe("Sin costo");
    expect(textoImporte(usd("0", 2))).toBe("2 sin dato");
    expect(textoImporte(usd("0", 1))).toBe("1 sin dato");
  });
  it("guaraníes sin decimales y con punto de miles; dólares con coma", () => {
    expect(textoImporte({ importe: "1234567.00000000", moneda: "PYG", sin_dato: 0 })).toBe("Gs. 1.234.567");
    expect(textoImporte(usd("1234.5"))).toBe("US$ 1.234,50");
  });
  it("lo que no llega al centavo no se redondea a cero", () => {
    expect(textoImporte(usd("0.00042"))).toBe("US$ 0,0004");
    expect(textoImporte(usd("0.0000001"))).toBe("menos de US$ 0,0001");
  });
  it("un negativo menor a un centavo conserva el signo", () => {
    expect(textoImporte(usd("-0.00042"))).toBe("US$ -0,0004");
    expect(textoImporte(usd("-0.0000001"))).toBe("mayor que US$ -0,0001");
    expect(textoImporte(usd("-1.5"))).toBe("US$ -1,50");
  });
  it("guaraníes: lo que no llega a 0,5 no se muestra «Gs. 0»", () => {
    const pyg = (importe: string) => ({ importe, moneda: "PYG", sin_dato: 0 });
    expect(textoImporte(pyg("0.4"))).toBe("menos de Gs. 1");
    expect(textoImporte(pyg("0.00000001"))).toBe("menos de Gs. 1");
    expect(textoImporte(pyg("-0.3"))).toBe("mayor que Gs. -1");
    expect(textoImporte({ importe: "0.2", moneda: "PYG", sin_dato: 2 })).toBe("menos de Gs. 1 + 2 sin dato");
    expect(textoImporte(pyg("0.5"))).toBe("Gs. 1");
    expect(textoImporte(pyg("0"))).toBe("Sin costo");
  });
  it("redondea sin pasar por número de coma flotante", () => {
    expect(textoImporte(usd("0.125"))).toBe("US$ 0,13");
    expect(textoImporte(usd("99999999999999.995"))).toBe("US$ 100.000.000.000.000,00");
  });
  it("una moneda desconocida se dice con su código", () => {
    expect(textoImporte({ importe: "5", moneda: "BRL", sin_dato: 0 })).toBe("BRL 5,00");
  });
  it("varias monedas no se suman: se listan", () => {
    expect(textoImportes([usd("1"), { importe: "5000", moneda: "PYG", sin_dato: 0 }], false)).toBe("US$ 1,00 · Gs. 5.000");
  });
  it("lista vacía: sin costo, o incluido en el plan", () => {
    expect(textoImportes([], false)).toBe("Sin costo");
    expect(textoImportes([], true)).toBe("Incluido en tu plan");
    expect(textoImportes([usd("2")], true)).toBe("US$ 2,00 · el resto, incluido en tu plan");
  });
  it("el componente pinta el texto y marca lo estimado", () => {
    expect(renderToStaticMarkup(<Importe valor={usd("1")} />)).toContain("US$ 1,00");
    expect(renderToStaticMarkup(<Importe valor={usd("1")} estimado />)).toContain("estimado");
    expect(renderToStaticMarkup(<Importe valor={null} />)).toContain("Sin dato");
    expect(renderToStaticMarkup(<Importe valor={[]} incluido />)).toContain("Incluido en tu plan");
  });
});
