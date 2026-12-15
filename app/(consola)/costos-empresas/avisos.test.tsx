import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AvisoGasto } from "@/lib/avisos-gasto";
import { AvisosDeLaEmpresa, AvisosDelHolding } from "./avisos";

const a = (tipo: AvisoGasto["tipo"], umbral: 80 | 100 = 80): AvisoGasto => ({ tipo, umbral, desde: "2026-12-10T00:00:00Z", visto: false });

describe("avisos de la consola", () => {
  it("la pestaña de la empresa muestra también los de uso interno", () => {
    const html = renderToStaticMarkup(<AvisosDeLaEmpresa avisos={[a("TECHO_INTERNO"), a("SIN_DATO", 100), a("PLAN_SIN_VERIFICAR", 100)]} />);
    expect(html).toContain("techo interno");
    expect(html).toContain("sin importe");
    expect(html).toContain("no se puede verificar su plan");
  });
  it("la lista agrupa por empresa y enlaza a su pestaña", () => {
    const html = renderToStaticMarkup(<AvisosDelHolding empresas={[{ tenant_id: "t-1", nombre: "Ferretería Sol", avisos: [a("CUPO"), a("CLAVE_RECHAZADA", 100)] }]} />);
    expect(html).toContain("Ferretería Sol");
    expect(html).toContain('href="/empresas/t-1/costos"');
    expect(html).toContain("Usó el 80 % de las respuestas incluidas");
  });
  it("sin avisos no pinta nada", () => {
    expect(renderToStaticMarkup(<AvisosDelHolding empresas={[]} />)).toBe("");
    expect(renderToStaticMarkup(<AvisosDeLaEmpresa avisos={[]} />)).toBe("");
  });
});
