import { describe, expect, it } from "vitest";
import { cantidadEnPalabras, formatearDiaLargo, formatearFecha, formatearHora, formatearNumero, inicioDeMes, resumenDeHoy } from "./formato";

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

describe("inicioDeMes (P2-I: mes calendario, no 30 días móviles)", () => {
  it("es el día 1 a las 00:00 de Asunción (03:00 UTC)", () => {
    expect(inicioDeMes(new Date("2026-11-28T15:00:00.000Z")).toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
  it("el día 1 a las 00:30 locales (03:30 UTC) todavía es el mes nuevo", () => {
    expect(inicioDeMes(new Date("2026-12-01T03:30:00.000Z")).toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
  it("a las 23:30 locales del último día (02:30 UTC del 1) todavía es el mes viejo", () => {
    expect(inicioDeMes(new Date("2026-12-01T02:30:00.000Z")).toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
});

describe("resumenDeHoy: cuenta EMPRESAS, no alertas", () => {
  it.each([
    [0, 0, "Todavía no hay ninguna empresa dada de alta."],
    [1, 0, "Una empresa conectada. Ninguna necesita que hagas algo."],
    [1, 1, "Una empresa conectada. Una necesita que hagas algo."],
    [6, 2, "Seis empresas conectadas. Dos necesitan que hagas algo."],
    [38, 3, "38 empresas conectadas. Tres necesitan que hagas algo."],
  ])("%i empresas, %i con alerta", (empresas, conAlerta, texto) => {
    expect(resumenDeHoy(empresas, conAlerta)).toBe(texto);
  });
});
