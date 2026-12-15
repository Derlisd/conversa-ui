import { describe, expect, it } from "vitest";
import { textoParaEmpresa, textoParaOperador, tonoDelAviso, type TipoAvisoGasto } from "./avisos-gasto";

const TODOS: TipoAvisoGasto[] = ["CUPO", "EXTRA", "CLAVE_PROPIA", "CLAVE_RECHAZADA", "TECHO_INTERNO", "PLAN_SIN_VERIFICAR", "SIN_DATO"];

describe("avisos de gasto", () => {
  it("la empresa tiene texto para sus cuatro tipos y ninguno para los internos", () => {
    expect(textoParaEmpresa({ tipo: "CUPO", umbral: 80 })).toBe("Ya usaste el 80 % de las respuestas incluidas en tu plan.");
    expect(textoParaEmpresa({ tipo: "CUPO", umbral: 100 })).toBe("Ya usaste todas las respuestas incluidas en tu plan.");
    expect(textoParaEmpresa({ tipo: "CLAVE_RECHAZADA", umbral: 100 })).toContain("clave propia de IA fue rechazada");
    for (const t of ["TECHO_INTERNO", "PLAN_SIN_VERIFICAR", "SIN_DATO"] as const) expect(textoParaEmpresa({ tipo: t, umbral: 100 })).toBe("");
  });
  it("la consola tiene texto para todos", () => {
    for (const t of TODOS) for (const u of [80, 100] as const) expect(textoParaOperador({ tipo: t, umbral: u }).length).toBeGreaterThan(10);
  });
  it("lo de la empresa no usa términos técnicos", () => {
    for (const t of ["CUPO", "EXTRA", "CLAVE_PROPIA", "CLAVE_RECHAZADA"] as const) expect(textoParaEmpresa({ tipo: t, umbral: 80 })).not.toMatch(/token|inferencia|payer|techo|tarifa/i);
  });
  it("100 % es rojo y 80 % es amarillo", () => {
    expect(tonoDelAviso(100)).toBe("bad");
    expect(tonoDelAviso(80)).toBe("warn");
  });
});
