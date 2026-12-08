import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("une clases y resuelve conflictos de Tailwind (gana la última)", () => {
    const oculto = false;
    expect(cn("p-2 text-ink", oculto && "hidden", "p-4")).toBe("text-ink p-4");
  });
});
