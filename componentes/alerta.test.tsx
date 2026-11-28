import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Alerta } from "@/lib/alertas";
import { Alertas, TEXTO_SIN_ALERTAS } from "./alerta";

const una: Alerta = {
  clase: "entregas",
  severidad: "alta",
  titulo: "Los avisos a X no están llegando",
  detalle: "2 entregas se rindieron.",
  accion: { texto: "Ver entregas", href: "/empresas/abc/entregas" },
  empresaId: "abc",
};

describe("Alertas", () => {
  it("sin alertas lo dice con palabras, no deja una sección vacía", () => {
    const html = renderToStaticMarkup(<Alertas alertas={[]} />);
    expect(html).toContain(TEXTO_SIN_ALERTAS);
    expect(TEXTO_SIN_ALERTAS).toBe("Nada necesita tu atención ahora.");
    expect(html).not.toContain("<ul");
  });

  it("con alertas, cada una lleva su botón con el destino y no aparece el texto del vacío", () => {
    const html = renderToStaticMarkup(<Alertas alertas={[una]} />);
    expect(html).not.toContain(TEXTO_SIN_ALERTAS);
    expect(html).toContain('href="/empresas/abc/entregas"');
    expect(html).toContain("Ver entregas");
  });
});
