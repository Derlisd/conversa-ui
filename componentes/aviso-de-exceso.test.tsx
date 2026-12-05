import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoDeExceso } from "./aviso-de-exceso";

const render = (consumo_del_mes: number, techo_mensual: number | null) =>
  renderToStaticMarkup(<AvisoDeExceso empresa={{ consumo_del_mes, techo_mensual }} />);

describe("AvisoDeExceso", () => {
  it("con 150 enviados y techo 100 dice 50 (el cableado: consumo y techo no se confunden)", () => {
    expect(render(150, 100)).toContain("por 50 mensajes.");
  });
  it("con 100 enviados y techo 150 no hay aviso (invertidos darían 50)", () => {
    expect(render(100, 150)).toBe("");
  });
  it("concuerda en singular: el primer mensaje que pasa el techo", () => {
    const html = render(101, 100);
    expect(html).toContain("por 1 mensaje.");
    expect(html).not.toContain("1 mensajes");
  });
  it.each([[100, 100], [86, 100], [500, null], [500, 0]])("%i enviados con techo %s: nada", (c, t) => {
    expect(render(c, t)).toBe("");
  });
  it("contesta que los mensajes siguen saliendo: el techo no corta nada", () => {
    expect(render(150, 100)).toContain("Tus mensajes siguen saliendo");
  });
  it("separa los miles con es-PY", () => {
    expect(render(3500, 2000)).toContain("por 1.500 mensajes.");
  });
});
