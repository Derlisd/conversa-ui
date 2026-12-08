import { describe, expect, it } from "vitest";
import { leerConsulta, urlDeEquipo } from "./consulta";

describe("leerConsulta", () => {
  it("sin parámetros: primera página de 20, sin filtros", () => {
    expect(leerConsulta({})).toEqual({ q: "", rol: "", pagina: 1, tamanio: 20 });
  });
  it("toma lo válido y descarta lo inválido", () => {
    expect(leerConsulta({ q: "  ana ", rol: "AGENTE", pagina: "3", tamanio: "50" })).toEqual({ q: "ana", rol: "AGENTE", pagina: 3, tamanio: 50 });
    expect(leerConsulta({ rol: "ROOT", pagina: "-2", tamanio: "7" })).toEqual({ q: "", rol: "", pagina: 1, tamanio: 20 });
    expect(leerConsulta({ pagina: "abc", q: ["a", "b"] })).toEqual({ q: "a", rol: "", pagina: 1, tamanio: 20 });
  });
});

describe("urlDeEquipo", () => {
  it("omite los valores por defecto", () => {
    expect(urlDeEquipo({ q: "", rol: "", pagina: 1, tamanio: 20 })).toBe("/equipo");
    expect(urlDeEquipo({ q: "ñu & co", rol: "ADMIN", pagina: 2, tamanio: 100 })).toBe("/equipo?q=%C3%B1u+%26+co&rol=ADMIN&pagina=2&tamanio=100");
  });
});
