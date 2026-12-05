import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { hayAccionPendiente, marcarAccion, RegionDeResultado, soltarAccion } from "./foco-tras-accion";

beforeEach(() => soltarAccion());

describe("la marca de acción pendiente", () => {
  it("sin marca no hay nada pendiente; marcada sí; soltada ya no", () => {
    expect(hayAccionPendiente()).toBe(false);
    marcarAccion();
    expect(hayAccionPendiente()).toBe(true);
    soltarAccion();
    expect(hayAccionPendiente()).toBe(false);
  });
  it("vence: un envío cuyo resultado nunca llegó no deja la marca armada para la próxima", () => {
    marcarAccion(1_000);
    expect(hayAccionPendiente(1_000 + 14_999)).toBe(true);
    expect(hayAccionPendiente(1_000 + 15_000)).toBe(false);
  });
});

describe("RegionDeResultado", () => {
  it("es una región viva que puede recibir el foco por programa (role=status, tabindex=-1)", () => {
    const html = renderToStaticMarkup(<RegionDeResultado clave="3">Hola</RegionDeResultado>);
    expect(html).toContain('role="status"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("Hola");
  });
});
