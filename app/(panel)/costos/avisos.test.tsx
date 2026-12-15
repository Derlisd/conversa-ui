import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AvisoGasto } from "@/lib/avisos-gasto";
import { AvisosDeGasto } from "./avisos";

const a = (tipo: AvisoGasto["tipo"], umbral: 80 | 100 = 80): AvisoGasto => ({ tipo, umbral, desde: "2026-12-10T00:00:00Z", visto: false });

describe("AvisosDeGasto", () => {
  it("muestra cada aviso una sola vez, con su enlace", () => {
    const html = renderToStaticMarkup(<AvisosDeGasto avisos={[a("CUPO"), a("CLAVE_PROPIA", 100)]} />);
    expect(html.match(/Ya usaste el 80 % de las respuestas incluidas/g)).toHaveLength(1);
    expect(html).toContain("Llegaste al tope de gasto con tu clave propia");
    expect(html).toContain('href="#topes"');
    expect(html).toContain('href="#clave"');
  });
  it("sin avisos no pinta nada", () => {
    expect(renderToStaticMarkup(<AvisosDeGasto avisos={[]} />)).toBe("");
  });
  it("ignora un tipo interno aunque llegara por error", () => {
    expect(renderToStaticMarkup(<AvisosDeGasto avisos={[a("TECHO_INTERNO"), a("SIN_DATO", 100)]} />)).toBe("");
  });
});
