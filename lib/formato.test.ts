import { describe, expect, it } from "vitest";
import { cantidadEnPalabras, formatearDiaLargo, formatearFecha, formatearHora, formatearNumero } from "./formato";

describe("formato", () => {
  it("separa miles como es-PY", () => expect(formatearNumero(1240)).toBe("1.240"));
  it("la fecha de alta, en la zona de Paraguay", () => {
    expect(formatearFecha("2026-08-02T12:00:00.000Z")).toBe("02 ago 2026");
    // 01:30 UTC del 3 es todavía el 2 en Asunción (UTC-3): la zona del servidor no cuenta.
    expect(formatearFecha("2026-08-03T01:30:00.000Z")).toBe("02 ago 2026");
  });
  it("una fecha rota da un guion, no 'Invalid Date'", () => expect(formatearFecha("basura")).toBe("—"));
  it("hora y día largo", () => {
    const d = new Date("2026-10-19T17:02:00.000Z"); // lunes
    expect(formatearHora(d)).toBe("14:02");
    expect(formatearDiaLargo(d)).toBe("lunes 19 de octubre");
  });
  it("cantidades en palabras hasta diez", () => {
    expect(cantidadEnPalabras(0)).toBe("Ninguna");
    expect(cantidadEnPalabras(2)).toBe("Dos");
    expect(cantidadEnPalabras(34)).toBe("34");
  });
});
