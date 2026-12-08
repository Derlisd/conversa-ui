import { describe, expect, it } from "vitest";
import { cantidadEnPalabras, formatearDiaLargo, formatearDuracion, formatearFecha, formatearHoraConSegundos, formatearHora, formatearNumero, finDeDia, inicioDeDia, inicioDeMes, rangoDePeriodo, resumenDeHoy } from "./formato";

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
  it("el último milisegundo del mes viejo (23:59:59.999 locales = 02:59:59.999Z del 1) todavía es el mes viejo", () => {
    expect(inicioDeMes(new Date("2026-12-01T02:59:59.999Z")).toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
  it("el primer instante del mes nuevo (00:00:00.000 locales = 03:00:00.000Z) ya es el mes nuevo", () => {
    expect(inicioDeMes(new Date("2026-12-01T03:00:00.000Z")).toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
  // El cruce de año es el único lugar donde un cálculo de mes se equivoca por DOCE meses en vez de por uno.
  it("cruce de año: el último milisegundo de 2026 todavía es diciembre de 2026", () => {
    expect(inicioDeMes(new Date("2027-01-01T02:59:59.999Z")).toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
  it("cruce de año: el primer instante de 2027 ya es enero de 2027", () => {
    expect(inicioDeMes(new Date("2027-01-01T03:00:00.000Z")).toISOString()).toBe("2027-01-01T03:00:00.000Z");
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

  it("duraciones: decimal bajo los 10 s, y cada unidad en su rango", () => {
    expect(formatearDuracion(400)).toBe("0,4 s");
    expect(formatearDuracion(2500)).toBe("2,5 s");
    expect(formatearDuracion(7000)).toBe("7 s");
    expect(formatearDuracion(0)).toBe("0 s");
    expect(formatearDuracion(31_000)).toBe("31 s");
    expect(formatearDuracion(125_000)).toBe("2 min 05 s");
    expect(formatearDuracion(3 * 3600_000 + 4 * 60_000)).toBe("3 h 04 min");
    expect(formatearDuracion(2 * 86_400_000 + 3 * 3600_000)).toBe("2 d 3 h");
  });
  it("una duración que no es un tiempo da un guion", () => {
    for (const malo of [-1, Number.NaN, Number.POSITIVE_INFINITY]) expect(formatearDuracion(malo)).toBe("—");
  });
  it("hora con segundos, en la zona de Paraguay", () => {
    expect(formatearHoraConSegundos(new Date("2026-10-19T17:02:09.000Z"))).toBe("14:02:09");
  });

  it("sin empresas con problema pero con el servicio en problemas, no dice que ninguna necesita nada", () => {
    expect(resumenDeHoy(1, 0, true)).toBe("Una empresa conectada. Ninguna empresa necesita que hagas algo, pero el servicio sí.");
  });
  it("con empresas con problema y el servicio también, lo dice", () => {
    expect(resumenDeHoy(6, 2, true)).toBe("Seis empresas conectadas. Dos necesitan que hagas algo. El servicio también necesita que hagas algo.");
    expect(resumenDeHoy(6, 1, true)).toBe("Seis empresas conectadas. Una necesita que hagas algo. El servicio también necesita que hagas algo.");
  });
  it("sin nada de nada sigue diciendo que ninguna necesita nada", () => {
    expect(resumenDeHoy(1, 0, false)).toBe("Una empresa conectada. Ninguna necesita que hagas algo.");
  });
});

describe("rangoDePeriodo (el selector de Consumo usa meses calendario de Asunción)", () => {
  const ahora = new Date("2026-11-28T15:00:00.000Z");
  it("el mes actual va del día 1 (03:00 UTC) hasta ahora", () => {
    const r = rangoDePeriodo("actual", ahora);
    expect(r.desde.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(r.hasta.toISOString()).toBe("2026-11-28T15:00:00.000Z");
  });
  it("el mes anterior termina un milisegundo antes del día 1 de este, y empieza el día 1 del anterior", () => {
    const r = rangoDePeriodo("anterior", ahora);
    expect(r.desde.toISOString()).toBe("2026-10-01T03:00:00.000Z");
    expect(r.hasta.toISOString()).toBe("2026-11-01T02:59:59.999Z");
  });
  it("cruza el año: enero mira diciembre", () => {
    const r = rangoDePeriodo("anterior", new Date("2027-01-15T12:00:00.000Z"));
    expect(r.desde.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(r.hasta.toISOString()).toBe("2027-01-01T02:59:59.999Z");
  });
  it("el día 1 a las 00:30 locales ya es el mes nuevo, y el anterior es el que acaba de cerrar", () => {
    const r = rangoDePeriodo("anterior", new Date("2026-12-01T03:30:00.000Z"));
    expect(r.desde.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(r.hasta.toISOString()).toBe("2026-12-01T02:59:59.999Z");
  });
});

describe("resumenDeHoy con la lista paginada", () => {
  it("no afirma nada de las empresas que no se ven", () => {
    expect(resumenDeHoy(45, 0, false, false)).toBe("45 empresas conectadas. Ninguna de las primeras necesita que hagas algo.");
    expect(resumenDeHoy(45, 2, false, false)).toBe("45 empresas conectadas. Dos de las primeras necesitan que hagas algo.");
    expect(resumenDeHoy(45, 1, true, false)).toContain("Una de las primeras necesita que hagas algo. El servicio también");
  });
});

describe("inicioDeDia y finDeDia (días de Asunción)", () => {
  it("las 00:00 de Asunción son 03:00 UTC con el horario actual (UTC-3)", () => {
    expect(inicioDeDia("2026-12-08")?.toISOString()).toBe("2026-12-08T03:00:00.000Z");
    expect(finDeDia("2026-12-08")?.toISOString()).toBe("2026-12-09T02:59:59.999Z");
  });
  it("rechaza lo que no es una fecha real", () => {
    expect(inicioDeDia("2026-02-30")).toBeNull();
    expect(inicioDeDia("08/12/2026")).toBeNull();
    expect(finDeDia("")).toBeNull();
  });
  it("coincide con inicioDeMes el día 1", () => {
    expect(inicioDeDia("2026-12-01")?.getTime()).toBe(inicioDeMes(new Date("2026-12-15T12:00:00Z")).getTime());
  });
});
