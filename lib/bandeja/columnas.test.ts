import { describe, expect, it } from "vitest";
import { conservarTarjetas, moverTarjeta, quitarTarjeta, textoDeMotivo, filasPorRecarga } from "./columnas";
import type { ColumnaTablero, Tarjeta } from "./tipos";

const tarjeta = (id: string, monto: number | null = null): Tarjeta => ({ id, monto: monto === null ? null : { moneda: "PYG", monto }, etapa: null, proxima_accion: null }) as unknown as Tarjeta;
const columna = (id: string, items: Tarjeta[], extra: Partial<ColumnaTablero> = {}): ColumnaTablero => ({
  etapa: { id, nombre: id, color: "#000000", orden: 0, tipo: "ABIERTA", clave: null },
  total: items.length,
  montos: [],
  items,
  siguiente: null,
  ...extra,
});

describe("columnas del tablero", () => {
  const base = () => [columna("a", [tarjeta("1", 100), tarjeta("2")], { total: 40, montos: [{ moneda: "PYG", monto: "100" }] }), columna("b", [tarjeta("3")])];

  it("mover pasa la tarjeta arriba de la otra columna, con su cantidad y su plata", () => {
    const [a, b] = moverTarjeta(base(), "1", "b");
    expect(a).toMatchObject({ total: 39, montos: [] });
    expect(a.items.map((t) => t.id)).toEqual(["2"]);
    expect(b).toMatchObject({ total: 2, montos: [{ moneda: "PYG", monto: 100 }] });
    expect(b.items.map((t) => t.id)).toEqual(["1", "3"]);
  });

  it("si ya está ahí o no está cargada no cambian los totales", () => {
    expect(moverTarjeta(base(), "1", "a").map((c) => c.total)).toEqual([40, 1]);
    expect(moverTarjeta(base(), "9", "b").map((c) => c.total)).toEqual([40, 1]);
  });

  it("quitar resta", () => {
    expect(quitarTarjeta(base(), "1")[0]).toMatchObject({ total: 39, montos: [] });
  });

  it("la que no cambió sigue siendo el mismo objeto", () => {
    const antes = base();
    const nuevas = conservarTarjetas(antes, base());
    expect(nuevas[0].items[0]).toBe(antes[0].items[0]);
  });

  it("los motivos automáticos se dicen en palabras y lo que escribió una persona queda igual", () => {
    expect(textoDeMotivo("ARMO_CARRITO")).toBe("Armó un carrito");
    expect(textoDeMotivo("Compró en otro lado")).toBe("Compró en otro lado");
    expect(textoDeMotivo(null)).toBeNull();
  });
});

describe("cuánto pide una relectura del tablero", () => {
  const con = (...largos: number[]) => largos.map((n) => ({ items: Array.from({ length: n }) })) as never;

  it("cuenta las páginas extra de todas las columnas, que salen por la misma ruta", () => {
    expect(filasPorRecarga(con(0, 0), 30)).toBe(0);
    expect(filasPorRecarga(con(30, 12), 30)).toBe(30);
    // Tres columnas con dos páginas de más cada una: seis pedidos por relectura, no dos.
    expect(filasPorRecarga(con(90, 90, 61, 5), 30)).toBe(180);
  });
});
