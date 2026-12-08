import { describe, expect, it } from "vitest";
import { comoPagina, consultaParaApi, hrefDeListado, leerConsulta, totalDePaginas } from "./listado";

const CONFIG = { ordenes: ["nombre", "creado_en"], filtros: { estado: ["ACTIVO", "SUSPENDIDO"] } } as const;

describe("leerConsulta", () => {
  it("da los valores por defecto sin parámetros", () => {
    expect(leerConsulta({}, CONFIG)).toEqual({ q: "", pagina: 1, tamanio: 20, dir: "asc", filtros: {} });
  });
  it("descarta lo inválido: página 0 o texto, tamaño fuera de 1-100, orden ajeno, filtro desconocido", () => {
    const c = leerConsulta({ pagina: "0", tamanio: "500", orden: "ruc", dir: "desc", estado: "BORRADO" }, CONFIG);
    expect(c).toEqual({ q: "", pagina: 1, tamanio: 20, dir: "asc", filtros: {} });
    expect(leerConsulta({ pagina: "abc" }, CONFIG).pagina).toBe(1);
  });
  it("acepta lo válido y recorta la búsqueda", () => {
    const c = leerConsulta({ q: "  ana  ", pagina: "3", tamanio: "50", orden: "nombre", dir: "desc", estado: "SUSPENDIDO" }, CONFIG);
    expect(c).toEqual({ q: "ana", pagina: 3, tamanio: 50, orden: "nombre", dir: "desc", filtros: { estado: "SUSPENDIDO" } });
  });
  it("usa el primer valor si el parámetro viene repetido", () => {
    expect(leerConsulta({ q: ["a", "b"] }, CONFIG).q).toBe("a");
  });
  it("aplica el orden por defecto cuando no se pide uno", () => {
    const c = leerConsulta({}, { ...CONFIG, ordenDefecto: { orden: "nombre", dir: "asc" } });
    expect(c.orden).toBe("nombre");
  });
});

describe("consultaParaApi", () => {
  it("manda sólo lo que tiene valor", () => {
    expect(consultaParaApi(leerConsulta({}, CONFIG)).toString()).toBe("pagina=1&tamanio=20");
    const c = leerConsulta({ q: "ana", orden: "nombre", dir: "desc", estado: "ACTIVO" }, CONFIG);
    expect(consultaParaApi(c).toString()).toBe("pagina=1&tamanio=20&q=ana&orden=nombre&dir=desc&estado=ACTIVO");
  });
});

describe("hrefDeListado", () => {
  const actual = leerConsulta({ q: "ana", pagina: "4", estado: "ACTIVO" }, CONFIG);
  it("un cambio de búsqueda o filtro vuelve a la página 1", () => {
    expect(hrefDeListado("/empresas", actual, { q: "luis" }, CONFIG)).toBe("/empresas?q=luis&estado=ACTIVO");
    expect(hrefDeListado("/empresas", actual, { filtros: { estado: undefined } }, CONFIG)).toBe("/empresas?q=ana");
  });
  it("pagina explícita mueve de página y la 1 no ensucia la URL", () => {
    expect(hrefDeListado("/empresas", actual, { pagina: 5 }, CONFIG)).toBe("/empresas?q=ana&pagina=5&estado=ACTIVO");
    expect(hrefDeListado("/empresas", actual, { pagina: 1 }, CONFIG)).toBe("/empresas?q=ana&estado=ACTIVO");
  });
  it("sin nada queda la ruta limpia", () => {
    expect(hrefDeListado("/empresas", leerConsulta({}, CONFIG), {}, CONFIG)).toBe("/empresas");
  });
  it("el orden por defecto no va en la URL; otro sí", () => {
    const cfg = { ...CONFIG, ordenDefecto: { orden: "nombre", dir: "asc" as const } };
    const base = leerConsulta({}, cfg);
    expect(hrefDeListado("/e", base, {}, cfg)).toBe("/e");
    expect(hrefDeListado("/e", base, { orden: "creado_en", dir: "desc" }, cfg)).toBe("/e?orden=creado_en&dir=desc");
  });
});

describe("comoPagina y totalDePaginas", () => {
  it("recorta el arreglo de la API vieja", () => {
    const c = leerConsulta({ pagina: "2", tamanio: "20" });
    const p = comoPagina(Array.from({ length: 45 }, (_, i) => i), c);
    expect(p.items).toHaveLength(20);
    expect(p.total).toBe(45);
  });
  it("deja pasar el sobre", () => {
    const sobre = { items: [1], total: 9, pagina: 1, tamanio: 20 };
    expect(comoPagina(sobre, leerConsulta({}))).toBe(sobre);
  });
  it("cuenta páginas, mínimo una", () => {
    expect(totalDePaginas(0, 20)).toBe(1);
    expect(totalDePaginas(41, 20)).toBe(3);
  });
});
