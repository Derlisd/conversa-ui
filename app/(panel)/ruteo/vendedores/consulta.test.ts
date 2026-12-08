import { describe, expect, it } from "vitest";
import { hrefDeListado } from "@/lib/listado";
import { CONFIG_VENDEDORES, RUTA_VENDEDORES, leerConsultaVendedores } from "./consulta";

describe("consulta ↔ URL de vendedores", () => {
  it("lee búsqueda, estado y página, y descarta lo inválido", () => {
    const c = leerConsultaVendedores({ q: " Juan ", estado: "sugeridos", pagina: "3" });
    expect(c).toMatchObject({ q: "Juan", pagina: 3, filtros: { estado: "sugeridos" } });
    expect(leerConsultaVendedores({ estado: "cualquiera", pagina: "-2" })).toMatchObject({ pagina: 1, filtros: {} });
  });
  it("la URL de una consulta se vuelve a leer igual", () => {
    const c = leerConsultaVendedores({ q: "ana", estado: "rotos", pagina: "2", tamanio: "50" });
    const href = hrefDeListado(RUTA_VENDEDORES, c, { pagina: c.pagina }, CONFIG_VENDEDORES);
    const params = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(leerConsultaVendedores(params)).toEqual(c);
  });
});
