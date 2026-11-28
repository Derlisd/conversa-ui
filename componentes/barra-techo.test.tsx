import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarraDeTecho } from "./barra-techo";

const render = (enviados: number, techo: number | null) => renderToStaticMarkup(<BarraDeTecho nombre="Uno" enviados={enviados} techo={techo} />);
// CSS modules en vitest: clases estables `<archivo>_<local>_<hash>`.
const barra = (html: string) => /<div class="([^"]*)" role="meter"/.exec(html)?.[1] ?? "";

describe("BarraDeTecho", () => {
  it.each([
    [79, false, false],
    [80, true, false],
    [99, true, false],
    [100, false, true],
    [130, false, true],
  ])("al %i%% el umbral es 80 / 100 (número fijo, no importado): media=%s alta=%s", (pct, media, alta) => {
    const clases = barra(render(pct, 100));
    expect(clases).toMatch(/barra/);
    expect(/_media_/.test(clases)).toBe(media);
    expect(/_alta_/.test(clases)).toBe(alta);
  });

  it("la cifra y el dibujo salen de la misma lectura: 43 de 50 dice 86% en el texto, en el meter y en el ancho", () => {
    const html = render(43, 50);
    expect(html).toContain("<b>43</b> de 50 mensajes");
    expect(html).toContain(">86%<");
    expect(html).toContain('aria-valuenow="86"');
    expect(html).toContain('aria-valuetext="86%"');
    expect(html).toContain("width:86%");
  });

  it("pasado el 100% el texto dice el porcentaje real y el dibujo se queda en 100", () => {
    const html = render(130, 100);
    expect(html).toContain(">130%<");
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain("width:100%");
  });

  it("null y 0 son sin techo: sin barra, sin porcentaje, sin 'de 0', sin NaN ni Infinity", () => {
    for (const techo of [null, 0]) {
      const html = render(500, techo);
      expect(html).toContain("Sin techo");
      expect(html).toContain("<b>500</b> mensajes enviados");
      expect(html).not.toContain('role="meter"');
      expect(html).not.toMatch(/%|de 0|NaN|Infinity/);
    }
  });

  it("los números de miles van con el separador es-PY", () => {
    expect(render(1724, 2000)).toContain("<b>1.724</b> de 2.000 mensajes");
  });

  it("la cifra es de la fuente de datos de verdad y con números tabulares (no basta 'mono': monospace lo satisface)", async () => {
    const css = (await import("node:fs")).readFileSync(new URL("./barra-techo.module.css", import.meta.url), "utf8");
    const regla = /\.cifra \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regla).toContain("var(--fuente-datos)");
    expect(regla).toContain("tabular-nums");
  });
});
