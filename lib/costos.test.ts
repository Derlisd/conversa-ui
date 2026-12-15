import { describe, expect, it } from "vitest";
import { ETIQUETA_DESTINO, textoTopeUsd, etiquetaHabilidad, leerConsultaCostos, mesActual, mesesElegibles, nombreDeMes, urlDeCostos } from "./costos";

describe("la consulta de costos sale de la URL, saneada", () => {
  it("valores por defecto", () => {
    expect(leerConsultaCostos({}, "2026-12")).toEqual({ mes: "2026-12", q: "", pagina: 1, tamanio: 20, orden: "fecha", dir: "desc", habilidad: "" });
  });
  it("lo inválido se descarta y nunca llega a la API", () => {
    const c = leerConsultaCostos({ mes: "2026-13", pagina: "-3", tamanio: "7", orden: "costo", dir: "x", habilidad: "inventada", q: "  ana  " }, "2026-12");
    expect(c).toEqual({ mes: "2026-12", q: "ana", pagina: 1, tamanio: 20, orden: "fecha", dir: "desc", habilidad: "" });
  });
  it("lo válido se respeta", () => {
    const c = leerConsultaCostos({ mes: "2026-10", pagina: "3", tamanio: "50", orden: "respuestas", dir: "asc", habilidad: "cuotas" }, "2026-12");
    expect(c).toMatchObject({ mes: "2026-10", pagina: 3, tamanio: 50, orden: "respuestas", dir: "asc", habilidad: "cuotas" });
  });
  it("la URL no escribe lo que está por defecto", () => {
    const base = leerConsultaCostos({}, "2026-12");
    expect(urlDeCostos(base, "2026-12")).toBe("/costos");
    expect(urlDeCostos({ ...base, q: "ana", pagina: 2 }, "2026-12")).toBe("/costos?q=ana&pagina=2#conversaciones");
    expect(urlDeCostos({ ...base, mes: "2026-11" }, "2026-12")).toBe("/costos?mes=2026-11");
  });
});

describe("meses", () => {
  it("el mes actual es el de Asunción, no el de UTC", () => {
    expect(mesActual(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12");
    expect(mesActual(new Date("2027-01-01T04:00:00Z"))).toBe("2027-01");
  });
  it("12 meses hacia atrás cruzando el año", () => {
    const m = mesesElegibles("2026-02");
    expect(m).toHaveLength(12);
    expect(m[0]).toBe("2026-02");
    expect(m[2]).toBe("2025-12");
  });
  it("nombre en español", () => expect(nombreDeMes("2026-12")).toBe("diciembre de 2026"));
});

describe("etiquetas visibles", () => {
  it("sin jerga técnica", () => {
    const todo = [...Object.values(ETIQUETA_DESTINO), etiquetaHabilidad("atencion"), etiquetaHabilidad("transcripcion")].join(" ");
    expect(todo).not.toMatch(/token|inferencia|payer|openrouter|modelo/i);
  });
  it("una habilidad desconocida no muestra la clave cruda", () => expect(etiquetaHabilidad("zzz_nueva")).toBe("Otra"));
});

describe("textoTopeUsd", () => {
  it.each([["25.0000", "25"], ["25.5000", "25,50"], ["25.50", "25,50"], ["0.0125", "0,0125"], ["1000.0000", "1000"]])("%s → %s", (e, s) => expect(textoTopeUsd(e)).toBe(s));
});
