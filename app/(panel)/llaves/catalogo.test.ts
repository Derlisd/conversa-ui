import { describe, expect, it } from "vitest";
import { estadoDeLlaves } from "./catalogo";

describe("estadoDeLlaves", () => {
  it("acepta los tres filtros", () => {
    expect(estadoDeLlaves("revocadas")).toBe("revocadas");
    expect(estadoDeLlaves("todas")).toBe("todas");
    expect(estadoDeLlaves("activas")).toBe("activas");
  });
  it("lo desconocido, repetido o ausente vale «activas»", () => {
    expect(estadoDeLlaves(undefined)).toBe("activas");
    expect(estadoDeLlaves("borradas")).toBe("activas");
    expect(estadoDeLlaves(["todas", "revocadas"])).toBe("activas");
  });
});
