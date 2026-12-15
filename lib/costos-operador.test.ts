import { describe, expect, it } from "vitest";
import {
  AVISO_EXPORTACION_PARCIAL, CONFIG_COSTOS_EMPRESAS, CONFIG_TARIFAS, esCsvParcial, esMesEnCurso, mesDeAsuncion, mesesParaElegir, textoFaltante, textoMercado, textoPrecioTarifa, urlDeExportacion,
} from "./costos-operador";
import { hrefDeListado, leerConsulta } from "./listado";

describe("la consulta de costos por empresa", () => {
  it("lee mes y filtros de la URL, descarta lo inválido", () => {
    const c = leerConsulta({ mes: "2026-11", clave_propia: "true", en_alerta: "quizá", con_sin_dato: "false", orden: "costo", dir: "desc", pagina: "3", q: " acme " }, CONFIG_COSTOS_EMPRESAS);
    expect(c.filtros).toEqual({ mes: "2026-11", clave_propia: "true", con_sin_dato: "false" });
    expect(c).toMatchObject({ orden: "costo", dir: "desc", pagina: 3, q: "acme" });
    expect(leerConsulta({ mes: "2026-13", orden: "margen" }, CONFIG_COSTOS_EMPRESAS)).toMatchObject({ filtros: {}, orden: "nombre" });
  });
  it("los filtros sobreviven al refresco: lo que se escribe en la URL se vuelve a leer igual", () => {
    const c = leerConsulta({ mes: "2026-11", en_alerta: "true", orden: "usadas", dir: "desc", pagina: "2" }, CONFIG_COSTOS_EMPRESAS);
    const href = hrefDeListado("/costos-empresas", c, { pagina: 2 }, CONFIG_COSTOS_EMPRESAS);
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(leerConsulta(params, CONFIG_COSTOS_EMPRESAS)).toEqual(c);
  });
  it("cambiar un filtro vuelve a la primera página y conserva el mes", () => {
    const c = leerConsulta({ mes: "2026-11", pagina: "4" }, CONFIG_COSTOS_EMPRESAS);
    const href = hrefDeListado("/costos-empresas", c, { filtros: { con_sin_dato: "true" } }, CONFIG_COSTOS_EMPRESAS);
    expect(href).toContain("con_sin_dato=true");
    expect(href).toContain("mes=2026-11");
    expect(href).not.toContain("pagina=");
  });
});

describe("la consulta de tarifas", () => {
  it("acepta tipo, moneda y anuladas válidos", () => {
    expect(leerConsulta({ tipo: "META", moneda: "USD", incluir_anuladas: "true" }, CONFIG_TARIFAS).filtros).toEqual({ tipo: "META", moneda: "USD", incluir_anuladas: "true" });
    expect(leerConsulta({ tipo: "X", moneda: "usd" }, CONFIG_TARIFAS).filtros).toEqual({});
  });
});

describe("meses y exportación", () => {
  it("el mes de Asunción cambia a las 00:00 locales, no de UTC", () => {
    expect(mesDeAsuncion(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
    expect(mesDeAsuncion(new Date("2026-12-01T04:00:00Z"))).toBe("2026-12");
  });
  it("los 12 últimos meses cruzan el año", () => {
    const m = mesesParaElegir("2026-02");
    expect(m).toHaveLength(12);
    expect(m.slice(0, 3)).toEqual(["2026-02", "2026-01", "2025-12"]);
  });
  it("el mes en curso se reconoce y su aviso dice que no se cargue con la del mes cerrado", () => {
    expect(esMesEnCurso("2026-12", new Date("2026-12-15T12:00:00Z"))).toBe(true);
    expect(esMesEnCurso("2026-11", new Date("2026-12-15T12:00:00Z"))).toBe(false);
    expect(AVISO_EXPORTACION_PARCIAL).toBe("Esta exportación es una foto hasta ahora; la del mes cerrado vuelve a traer todo, no cargues las dos en contabilidad.");
  });
  it("la URL de la exportación no lleva token ni apunta a la API", () => {
    expect(urlDeExportacion("2026-11")).toBe("/costos-empresas/exportar?mes=2026-11");
  });
  it("un CSV parcial se reconoce por su primera fila, con o sin BOM", () => {
    expect(esCsvParcial("﻿Parcial hasta 2026-12-15T00:00:00.000Z\r\nMes;")).toBe(true);
    expect(esCsvParcial("Parcial hasta x")).toBe(true);
    expect(esCsvParcial("Mes;Empresa")).toBe(false);
  });
});

describe("textos de tarifas", () => {
  it("el precio se dice con coma y su unidad", () => {
    expect(textoPrecioTarifa({ tipo: "META", precio_entrada: "0.0350", precio_salida: null, moneda: "USD" })).toBe("USD 0,0350 por mensaje entregado");
    expect(textoPrecioTarifa({ tipo: "IA", precio_entrada: "0.15", precio_salida: "0.60", moneda: "USD" })).toContain("0,15 / 0,60 por millón");
  });
  it("mercado y faltantes", () => {
    expect(textoMercado({ mercado: "Paraguay", prefijos: ["595"] })).toBe("Paraguay (+595)");
    expect(textoMercado({ mercado: null, prefijos: [] })).toBe("Todos");
    expect(textoFaltante({ tipo: "META", clave: "META_MARKETING", prefijo: "595" })).toBe("Meta · marketing, destino +595");
    expect(textoFaltante({ tipo: "IA", clave: "openai/x", prefijo: null })).toBe("Modelo de IA openai/x");
  });
});
