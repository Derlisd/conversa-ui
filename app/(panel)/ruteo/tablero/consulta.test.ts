import { describe, expect, it } from "vitest";
import { filtrosComunes, leerConsultaTablero, queryConversaciones, urlTablero } from "./consulta";

const U = "11111111-1111-4111-8111-111111111111";
describe("consulta ↔ URL del tablero", () => {
  it("descarta lo inválido", () => {
    const c = leerConsultaTablero({ desde: "ayer", usuario_id: "x", equipo_id: U, area: "Ventas ", filtro: "inventado", pagina: "-1", porden: "otro" });
    expect(c).toMatchObject({ desde: "", usuario_id: "", equipo_id: U, area: "", filtro: "", pagina: 1, porden: "email" });
  });
  it("la URL de una consulta se vuelve a leer igual", () => {
    const c = leerConsultaTablero({ desde: "2026-12-01", hasta: "2026-12-07", usuario_id: U, area: "ventas", filtro: "sla_vencido", q: "ana", pagina: "3", pq: "x", ppagina: "2", porden: "mediana", pdir: "desc", tamanio: "50" });
    const params = Object.fromEntries(new URL(urlTablero(c, { pagina: 3 }), "http://x").searchParams);
    expect(leerConsultaTablero(params)).toEqual(c);
  });
  it("cambiar un filtro vuelve a la primera página; la URL por defecto es limpia", () => {
    const c = leerConsultaTablero({ pagina: "4", ppagina: "2" });
    expect(urlTablero(c, { filtro: "esperando" })).toBe("/ruteo/tablero?filtro=esperando");
    expect(urlTablero(c, { pagina: 1, ppagina: 1 })).toBe("/ruteo/tablero");
  });
  it("manda a la API los días completos en Paraguay y el filtro", () => {
    const c = leerConsultaTablero({ desde: "2026-12-01", hasta: "2026-12-02", filtro: "manual", area: "ventas" });
    expect(filtrosComunes(c).get("desde")).toBe("2026-12-01T03:00:00.000Z");
    expect(filtrosComunes(c).get("hasta")).toBe("2026-12-03T02:59:59.000Z");
    expect(filtrosComunes(c, false).has("desde")).toBe(false);
    expect(queryConversaciones(c).get("filtro")).toBe("manual");
    expect(queryConversaciones(c).get("area")).toBe("ventas");
  });
});
