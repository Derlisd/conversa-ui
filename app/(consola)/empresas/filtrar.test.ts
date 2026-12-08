import { describe, expect, it } from "vitest";
import { FILTRO_EMPRESAS_VACIO, filtrarEmpresas, filtrosActivos } from "./filtrar";

const e = (nombre: string, extra: Partial<{ slug: string; ruc: string | null; suspendida: boolean; canales: number }> = {}) => ({
  nombre, slug: extra.slug ?? nombre.toLowerCase().replace(/\s/g, "-"), ruc: extra.ruc ?? null, suspendida: extra.suspendida ?? false, canales: extra.canales ?? 0,
});
const lista = [e("Acción SA", { canales: 1 }), e("Comercial Kety", { ruc: "80012345-6", canales: 2 }), e("Colas SA", { suspendida: true })];

describe("filtrarEmpresas", () => {
  it("sin filtros devuelve todas", () => expect(filtrarEmpresas(lista, FILTRO_EMPRESAS_VACIO)).toHaveLength(3));
  it("busca por nombre sin acentos ni mayúsculas", () => expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, texto: "accion" }).map((x) => x.nombre)).toEqual(["Acción SA"]));
  it("busca por identificador", () => expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, texto: "comercial-kety" })).toHaveLength(1));
  it("busca por RUC con o sin puntos y guión", () => {
    expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, texto: "80.012.345" }).map((x) => x.nombre)).toEqual(["Comercial Kety"]);
    expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, texto: "800123456" }).map((x) => x.nombre)).toEqual(["Comercial Kety"]);
  });
  it("filtra por estado y por canales", () => {
    expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, estado: "suspendidas" }).map((x) => x.nombre)).toEqual(["Colas SA"]);
    expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, estado: "activas", canales: "sin" })).toEqual([]);
    expect(filtrarEmpresas(lista, { ...FILTRO_EMPRESAS_VACIO, canales: "con" })).toHaveLength(2);
  });
  it("cuenta los filtros puestos", () => expect(filtrosActivos({ texto: "x", estado: "activas", canales: "sin" })).toBe(2));
});
