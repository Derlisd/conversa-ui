import { describe, expect, it } from "vitest";
import { AYUDA_TECHO, NOTA_TECHO } from "./config";

describe("los textos del techo de consumo", () => {
  it("dicen que frena al bot y que no frena a las personas ni a los envíos por API", () => {
    expect(NOTA_TECHO).toContain("frena al bot");
    expect(NOTA_TECHO).toContain("No frena a las personas");
    expect(NOTA_TECHO).toContain("envíos por API");
    expect(AYUDA_TECHO).toContain("el bot deja de responder");
  });
  it("ya no dicen que el techo no corta nada", () => {
    for (const t of [NOTA_TECHO, AYUDA_TECHO]) expect(t).not.toMatch(/no frena nada|todavía no corta|no corta ning/i);
  });
});
