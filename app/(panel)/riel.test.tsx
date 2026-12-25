import { describe, expect, it } from "vitest";
import { config } from "../../proxy";
import { SECCIONES_DEL_PANEL, seccionesVisibles } from "./riel";

/** El riel lista a mano las pantallas del panel: que cada una exista de verdad detrás del proxy (sin cookie va a /entrar). */
describe("el riel del panel", () => {
  it("cada entrada está en el matcher de proxy.ts, y son doce con la bandeja segunda", () => {
    expect(SECCIONES_DEL_PANEL).toHaveLength(12);
    expect(SECCIONES_DEL_PANEL[1].href).toBe("/bandeja");
    // `/bandeja` entra al matcher junto con su pantalla (antes, `lib/proxy.test.ts` lo prohíbe): ahí se quita esta excepción.
    for (const { href } of SECCIONES_DEL_PANEL.filter((s) => s.href !== "/bandeja")) expect(config.matcher, href).toContain(href);
  });

  it("con una API sin recordatorios (404), la sección no se ofrece", () => {
    expect(seccionesVisibles(true).map((s) => s.href)).not.toContain("/seguimientos");
    expect(seccionesVisibles(true)).toHaveLength(11);
    expect(seccionesVisibles(false).map((s) => s.href)).toContain("/seguimientos");
  });
});
