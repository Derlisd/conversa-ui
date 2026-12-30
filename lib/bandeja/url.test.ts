import { describe, expect, it } from "vitest";
import { consultaDeLista, consultaDeTablero, escribirUrl, leerUrl, type EstadoUrl } from "./url";

const A = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
const B = "12b0c291-6d93-44f6-823a-6d30d696fbff";
const leer = (q: string) => leerUrl(new URLSearchParams(q));
const DEFECTO: EstadoUrl = { pestania: "mias", vista: null, orden: "prioridad", filtros: {}, conversacion: null };

const COMPLETO: EstadoUrl = {
  pestania: "todas",
  vista: A,
  orden: "antiguas",
  conversacion: B,
  filtros: {
    estado: ["ABIERTA", "HUMANO"],
    asignado: "nadie",
    equipo_id: A,
    canal_id: B,
    etiqueta_ids: [A, B],
    sin_responder: true,
    ventana: "por_vencer",
    con_carrito: false,
    con_descuento_pendiente: true,
    sla: "vencido",
    desde: "2026-12-01",
    hasta: "2026-12-24T10:00:00-03:00",
    q: "a&b = c",
  },
};

describe("el estado de la bandeja en la URL", () => {
  it("vacío es mias, prioridad y sin filtros, y se escribe como /bandeja", () => {
    expect(leer("")).toEqual(DEFECTO);
    expect(escribirUrl(DEFECTO)).toBe("/bandeja");
  });

  it("ida y vuelta con todos los filtros y arreglos repetidos", () => {
    const url = escribirUrl(COMPLETO);
    expect(url.startsWith("/bandeja?")).toBe(true);
    const p = new URL(url, "http://x").searchParams;
    expect(p.getAll("etiqueta_ids")).toEqual([A, B]);
    expect([p.get("p"), p.get("vista"), p.get("orden"), p.get("c")]).toEqual(["todas", A, "antiguas", B]);
    expect(leerUrl(p)).toEqual(COMPLETO);
  });

  it("los valores inventados caen en el defecto y un c que no es UUID en null", () => {
    expect(
      leer(
        "p=x&vista=1&orden=azar&c=../mi-empresa&estado=ROTA&asignado=otro&equipo_id=1&canal_id=1&etiqueta_ids=z&sin_responder=1&ventana=x&con_carrito=si&sla=x&desde=ayer&hasta=2026-02-30&q=%20%20&inventado=1",
      ),
    ).toEqual(DEFECTO);
    expect(leer(`estado=ABIERTA&estado=ROTA&etiqueta_ids=${A}&etiqueta_ids=${A}&q=${"x".repeat(101)}`).filtros).toEqual({ estado: ["ABIERTA"], etiqueta_ids: [A] });
  });

  it("cerradas nunca pide prioridad (usa recientes)", () => {
    expect(leer("p=cerradas").orden).toBe("recientes");
    expect(leer("p=cerradas&orden=prioridad").orden).toBe("recientes");
    expect(leer("p=cerradas&orden=antiguas").orden).toBe("antiguas");
    expect(escribirUrl({ ...DEFECTO, pestania: "cerradas", orden: "recientes" })).toBe("/bandeja?p=cerradas");
    expect(consultaDeLista({ ...DEFECTO, pestania: "cerradas" }).get("orden")).toBe("recientes");
  });

  it("consultaDeLista manda pestania, vista_id, orden, cursor, tamanio=30 y los filtros, sin la conversación", () => {
    const q = consultaDeLista(COMPLETO, "cur");
    expect([q.get("pestania"), q.get("vista_id"), q.get("orden"), q.get("cursor"), q.get("tamanio")]).toEqual(["todas", A, "antiguas", "cur", "30"]);
    expect(q.getAll("estado")).toEqual(["ABIERTA", "HUMANO"]);
    expect(q.get("con_carrito")).toBe("false");
    expect(q.has("c") || q.has("p") || q.has("vista")).toBe(false);
    expect(consultaDeLista(DEFECTO).toString()).toBe("pestania=mias&orden=prioridad&tamanio=30");
  });
});

describe("leerUrl: fechas que la API rechazaría", () => {
  it.each(["2026-02-29", "0001-01-01", "1969-12-31", "9001-01-01"])("%s se ignora", (f) => {
    expect(leerUrl(new URLSearchParams({ desde: f })).filtros.desde).toBeUndefined();
  });

  it.each(["2028-02-29", "1970-01-01", "9000-12-31"])("%s vale", (f) => {
    expect(leerUrl(new URLSearchParams({ desde: f })).filtros.desde).toBe(f);
  });
});

describe("tablero", () => {
  it("el modo va y vuelve por la URL; lo que no es «tablero» no cuenta", () => {
    expect(leer("modo=tablero").modo).toBe("tablero");
    expect(leer("modo=otro")).toEqual(DEFECTO);
    expect(escribirUrl({ ...DEFECTO, modo: "tablero" })).toBe("/bandeja?modo=tablero");
    expect(escribirUrl(DEFECTO)).toBe("/bandeja");
  });

  it("la consulta del tablero son los filtros de la lista sin el estado", () => {
    const q = consultaDeTablero({ estado: ["CERRADA"], asignado: "yo", etiqueta_ids: [A, B], q: "hola" });
    expect([...q]).toEqual([["asignado", "yo"], ["etiqueta_ids", A], ["etiqueta_ids", B], ["q", "hola"]]);
  });
});
