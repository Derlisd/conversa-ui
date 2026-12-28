import { describe, expect, it } from "vitest";
import { config } from "../../proxy";
import { SECCIONES_DEL_PANEL, seccionesVisibles } from "./riel";

/** El riel lista a mano las pantallas del panel: que cada una exista de verdad detrás del proxy (sin cookie va a /entrar). */
describe("el riel del panel", () => {
  it("cada entrada está en el matcher de proxy.ts, y son catorce con la bandeja segunda", () => {
    expect(SECCIONES_DEL_PANEL).toHaveLength(14);
    expect(SECCIONES_DEL_PANEL[1].href).toBe("/bandeja");
    for (const { href } of SECCIONES_DEL_PANEL) expect(config.matcher, href).toContain(href);
  });

  it("«Ajustes de la bandeja» va después de «Ruteo», con sus subrutas detrás del proxy", () => {
    const hrefs = SECCIONES_DEL_PANEL.map((x) => x.href) as string[];
    expect(hrefs[hrefs.indexOf("/ruteo") + 1]).toBe("/ajustes-bandeja");
    expect(config.matcher).toContain("/ajustes-bandeja/:path*");
  });

  it("con una API sin recordatorios (404), la sección no se ofrece", () => {
    expect(seccionesVisibles(true).map((s) => s.href)).not.toContain("/seguimientos");
    expect(seccionesVisibles(true)).toHaveLength(13);
    expect(seccionesVisibles(false).map((s) => s.href)).toContain("/seguimientos");
  });
});
