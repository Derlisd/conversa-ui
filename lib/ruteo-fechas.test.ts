import { describe, expect, it } from "vitest";
import { diaEnParaguay, esDia, finDelDia, inicioDelDia } from "./ruteo-fechas";

describe("fechas del ruteo en hora de Paraguay", () => {
  it("el día entero va de 00:00 a 23:59:59 en -03:00", () => {
    expect(inicioDelDia("2026-12-20")).toBe("2026-12-20T03:00:00.000Z");
    expect(finDelDia("2026-12-20")).toBe("2026-12-21T02:59:59.000Z");
  });
  it("ida y vuelta no corren el día (el límite del día es el caso que falla con slice(0,10))", () => {
    for (const d of ["2026-12-20", "2026-12-31", "2027-01-01", "2026-03-01"]) {
      expect(diaEnParaguay(finDelDia(d))).toBe(d);
      expect(diaEnParaguay(inicioDelDia(d))).toBe(d);
    }
    // 02:59:59Z del 21 es todavía el 20 en Paraguay.
    expect(diaEnParaguay("2026-12-21T02:59:59.000Z")).toBe("2026-12-20");
    expect(diaEnParaguay("2026-12-21T03:00:00.000Z")).toBe("2026-12-21");
  });
  it("valores raros dan vacío", () => {
    expect(diaEnParaguay(null)).toBe("");
    expect(diaEnParaguay("nada")).toBe("");
    expect(esDia("2026-13-45")).toBe(false);
    expect(esDia("2026-12-20")).toBe(true);
  });
});
