import { describe, expect, it } from "vitest";
import { config } from "../../proxy";
import { SECCIONES_DEL_PANEL } from "./riel";

/** El riel lista a mano las pantallas del panel: que cada una exista de verdad detrás del proxy (sin cookie va a /entrar). */
describe("el riel del panel", () => {
  it("cada entrada está en el matcher de proxy.ts, y son cinco", () => {
    expect(SECCIONES_DEL_PANEL).toHaveLength(5);
    for (const { href } of SECCIONES_DEL_PANEL) expect(config.matcher, href).toContain(href);
  });
});
