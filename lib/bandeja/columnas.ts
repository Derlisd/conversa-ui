/** Lo que se le hace a las columnas del tablero. Puro. */
import { textoImporte } from "@/componentes/importe";
import type { ColumnaTablero, MontoBandeja, Tarjeta } from "./tipos";

const MOTIVOS: Record<string, string> = {
  CONSULTO_PRODUCTO: "Preguntó por un producto",
  ARMO_CARRITO: "Armó un carrito",
  CONFIRMO_COMPRA: "Confirmó la compra",
  PAGO: "Pagó",
};

/** El motivo en palabras: los automáticos tienen su texto; lo que escribió una persona va tal cual. */
export const textoDeMotivo = (motivo: string | null | undefined): string | null => (motivo ? (MOTIVOS[motivo] ?? motivo) : null);

export const textoDeMonto = ({ monto, moneda }: MontoBandeja): string => textoImporte({ importe: String(monto), moneda, sin_dato: 0 }, "0");

export const tarjetasDe = (columnas: readonly ColumnaTablero[] | null): Tarjeta[] => columnas?.flatMap((c) => c.items) ?? [];

export const columnaDe = (columnas: readonly ColumnaTablero[], id: string): ColumnaTablero | undefined => columnas.find((c) => c.items.some((t) => t.id === id));

/**
 * Para espaciar las relecturas como las de la lista: las páginas extra de todas las columnas salen por la misma ruta, así que se
 * suman. Devuelve cuántas filas equivalen a esos pedidos.
 */
export function filasPorRecarga(columnas: readonly ColumnaTablero[], tamanio: number): number {
  const extra = columnas.reduce((n, c) => n + Math.max(Math.ceil(c.items.length / tamanio) - 1, 0), 0);
  return tamanio * Math.max(extra, columnas.some((c) => c.items.length) ? 1 : 0);
}

/** Los montos con `m` sumado o restado. Se redondea a centavos para que no queden colas de la coma flotante. */
function sumar(montos: MontoBandeja[], m: MontoBandeja | null, signo: 1 | -1): MontoBandeja[] {
  if (!m) return montos;
  const antes = montos.find((x) => x.moneda === m.moneda);
  const total = Math.round((Number(antes?.monto ?? 0) + signo * Number(m.monto)) * 100) / 100;
  if (!antes) return total > 0 ? [...montos, { moneda: m.moneda, monto: total }] : montos;
  return total > 0 ? montos.map((x) => (x === antes ? { moneda: m.moneda, monto: total } : x)) : montos.filter((x) => x !== antes);
}

export function quitarTarjeta(columnas: ColumnaTablero[], id: string): ColumnaTablero[] {
  const origen = columnaDe(columnas, id);
  if (!origen) return columnas;
  const tarjeta = origen.items.find((t) => t.id === id)!;
  return columnas.map((c) => (c === origen ? { ...c, total: Math.max(c.total - 1, 0), montos: sumar(c.montos, tarjeta.monto, -1), items: c.items.filter((t) => t.id !== id) } : c));
}

export function cambiarTarjeta(columnas: ColumnaTablero[], id: string, parche: Partial<Tarjeta>): ColumnaTablero[] {
  return columnas.map((c) => (c.items.some((t) => t.id === id) ? { ...c, items: c.items.map((t) => (t.id === id ? { ...t, ...parche } : t)) } : c));
}

/** Pasa la tarjeta al principio de `destino`, con sus totales. Si no está o ya está ahí, solo se le aplica el parche. */
export function moverTarjeta(columnas: ColumnaTablero[], id: string, destino: string, parche: Partial<Tarjeta> = {}): ColumnaTablero[] {
  const origen = columnaDe(columnas, id);
  if (!origen || origen.etapa.id === destino || !columnas.some((c) => c.etapa.id === destino)) return cambiarTarjeta(columnas, id, parche);
  const tarjeta = { ...origen.items.find((t) => t.id === id)!, ...parche };
  return quitarTarjeta(columnas, id).map((c) => (c.etapa.id === destino ? { ...c, total: c.total + 1, montos: sumar(c.montos, tarjeta.monto, 1), items: [tarjeta, ...c.items] } : c));
}

/** La que no cambió sigue siendo el mismo objeto: su tarjeta no se vuelve a dibujar. */
export function conservarTarjetas(antes: readonly ColumnaTablero[] | null, nuevas: ColumnaTablero[]): ColumnaTablero[] {
  const porId = new Map(tarjetasDe(antes).map((t) => [t.id, t]));
  return nuevas.map((c) => ({
    ...c,
    items: c.items.map((t) => {
      const previa = porId.get(t.id);
      return previa && JSON.stringify(previa) === JSON.stringify(t) ? previa : t;
    }),
  }));
}
