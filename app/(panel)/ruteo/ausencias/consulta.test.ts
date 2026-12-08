import { describe, expect, it } from "vitest";
import { hrefDeListado } from "@/lib/listado";
import { CONFIG_AUSENCIAS, RUTA_AUSENCIAS, consultaAusenciasParaApi, leerConsultaAusencias } from "./consulta";
import { consultaParaApi } from "@/lib/listado";

const U = "11111111-1111-4111-8111-111111111111";
describe("consulta ↔ URL de ausencias", () => {
  it("descarta persona y fechas inválidas y conserva las válidas", () => {
    expect(leerConsultaAusencias({ usuario_id: "x", desde: "ayer", hasta: "2026-12-31", vigentes: "true" }).filtros).toEqual({ vigentes: "true", hasta: "2026-12-31" });
  });
  it("la URL se vuelve a leer igual", () => {
    const c = leerConsultaAusencias({ usuario_id: U, desde: "2026-12-01", pagina: "2" });
    const params = Object.fromEntries(new URL(hrefDeListado(RUTA_AUSENCIAS, c, { pagina: c.pagina }, CONFIG_AUSENCIAS), "http://x").searchParams);
    expect(leerConsultaAusencias(params)).toEqual(c);
  });
  it("los días del filtro cubren el día entero en Paraguay", () => {
    const c = leerConsultaAusencias({ desde: "2026-12-01", hasta: "2026-12-02" });
    const q = consultaAusenciasParaApi(consultaParaApi(c), c);
    expect(q.get("desde")).toBe("2026-12-01T03:00:00.000Z");
    expect(q.get("hasta")).toBe("2026-12-03T02:59:59.000Z");
  });
});
