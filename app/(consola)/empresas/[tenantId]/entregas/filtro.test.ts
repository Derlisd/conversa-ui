import { describe, expect, it } from "vitest";
import { consultaExtra, leerFiltrosExtra, rangoParaApi } from "./filtro";

const W = "33333333-3333-4333-8333-333333333333";

describe("leerFiltrosExtra", () => {
  it("acepta un UUID y días reales", () => {
    expect(leerFiltrosExtra({ webhook_id: W, desde: "2026-12-01", hasta: "2026-12-08" })).toEqual({ webhook_id: W, desde: "2026-12-01", hasta: "2026-12-08" });
  });
  it("descarta lo inválido (no llega a la API ni a la URL)", () => {
    expect(leerFiltrosExtra({ webhook_id: "no-uuid", desde: "2026-02-31", hasta: "ayer" })).toEqual({});
    expect(leerFiltrosExtra({})).toEqual({});
  });
});

describe("rangoParaApi", () => {
  it("desde es el comienzo del día en Asunción y hasta el último milisegundo del suyo", () => {
    expect(rangoParaApi({ desde: "2026-12-01", hasta: "2026-12-08" })).toEqual({ desde: "2026-12-01T03:00:00.000Z", hasta: "2026-12-09T02:59:59.999Z" });
    expect(rangoParaApi({})).toEqual({});
  });
});

describe("consultaExtra", () => {
  it("arma el trozo de URL, codificado, o nada", () => {
    expect(consultaExtra({ webhook_id: W, desde: "2026-12-01" })).toBe(`&webhook_id=${W}&desde=2026-12-01`);
    expect(consultaExtra({})).toBe("");
  });
});
