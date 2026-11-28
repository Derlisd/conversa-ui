import { describe, expect, it } from "vitest";
import { leerTecho } from "./techo";

describe("leerTecho", () => {
  it("vacío (o sólo espacios) es sin techo: null", () => {
    expect(leerTecho("")).toEqual({ ok: true, valor: null });
    expect(leerTecho("   ")).toEqual({ ok: true, valor: null });
  });
  it("0 se manda como 0, no como null ni como otra cosa", () => {
    expect(leerTecho("0")).toEqual({ ok: true, valor: 0 });
    expect(leerTecho("000")).toEqual({ ok: true, valor: 0 });
  });
  it("un entero se manda como número", () => {
    expect(leerTecho("12000")).toEqual({ ok: true, valor: 12000 });
    expect(leerTecho(" 50 ")).toEqual({ ok: true, valor: 50 });
  });
  it("un negativo se rechaza con su propio mensaje", () => {
    const r = leerTecho("-5");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain("negativo");
    expect(leerTecho("-0").ok).toBe(false);
  });
  it("decimales, separadores, notación científica y letras se rechazan", () => {
    for (const malo of ["1.5", "1,5", "1e3", "12.000", "diez", "0x10", "+5", "5 5"]) expect(leerTecho(malo).ok, malo).toBe(false);
  });
  it("el tope es el de la columna Int: 2147483647 pasa, 2147483648 no", () => {
    expect(leerTecho("2147483647")).toEqual({ ok: true, valor: 2147483647 });
    expect(leerTecho("2147483648").ok).toBe(false);
    expect(leerTecho("9".repeat(400)).ok).toBe(false);
  });
});
