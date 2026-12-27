import { describe, expect, it } from "vitest";
import { nombreDeCanal } from "./alertas";
import { confirmaAlGuardar } from "./confirma-al-guardar";

describe("Instagram y Messenger en los nombres", () => {
  it("se nombran como los conoce la gente", () => {
    expect(nombreDeCanal("INSTAGRAM", "META_INSTAGRAM")).toBe("Instagram (Meta)");
    expect(nombreDeCanal("MESSENGER", "META_MESSENGER")).toBe("Messenger (Meta)");
  });

  it("se comprueban con Meta antes de guardar", () => {
    expect([confirmaAlGuardar("META_INSTAGRAM"), confirmaAlGuardar("META_MESSENGER"), confirmaAlGuardar("SMTP")]).toEqual([true, true, false]);
  });
});
