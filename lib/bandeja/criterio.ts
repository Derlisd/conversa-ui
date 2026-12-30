/** «¿Por qué recomendó esto?»: el `criterio` de un turno del bot dicho en frases claras. Puro. */
import type { CriterioBot } from "./tipos";
import { PRIORIDAD, type Prioridad } from "../guia-venta";

const SIMBOLO: Record<string, string> = { PYG: "Gs.", USD: "US$" };

function importe(valor: number, moneda: string | null): string {
  const numero = new Intl.NumberFormat("de-DE", { maximumFractionDigits: moneda === "PYG" ? 0 : 2 }).format(valor);
  const simbolo = moneda ? (SIMBOLO[moneda] ?? moneda) : "";
  return simbolo ? `${simbolo} ${numero}` : numero;
}

function presupuesto({ precio_min: min, precio_max: max, moneda }: CriterioBot): string | null {
  if (min !== null && max !== null) return `Presupuesto: entre ${importe(min, moneda)} y ${importe(max, moneda)}.`;
  if (max !== null) return `Presupuesto: hasta ${importe(max, moneda)}.`;
  return min !== null ? `Presupuesto: desde ${importe(min, moneda)}.` : null;
}

function cuantas({ encontrados, mostrados }: CriterioBot): string {
  if (encontrados <= 0) return "No encontró opciones.";
  const habia = encontrados === 1 ? "Había 1 opción" : `Había ${encontrados} opciones`;
  if (mostrados <= 0) return `${habia} y todavía no mostró ninguna.`;
  if (encontrados === 1) return `${habia} y la mostró.`;
  return `${habia} y mostró ${mostrados}.`;
}

/** La API manda el valor del enum; en cualquiera de las dos cajas. Uno que no se conoce se calla. */
function priorizo(valor: string | null): string | null {
  const clave = valor?.toUpperCase() as Prioridad | undefined;
  if (!clave || !(clave in PRIORIDAD)) return null;
  const nombre = PRIORIDAD[clave].nombre;
  return `Puso primero ${nombre[0].toLowerCase()}${nombre.slice(1)}.`;
}

export function frasesDeCriterio(c: CriterioBot): string[] {
  return [
    c.busco ? `Buscó «${c.busco}».` : "Miró las opciones de la tienda sin un producto concreto.",
    c.necesita ? `El cliente dijo que necesita: «${c.necesita}».` : null,
    presupuesto(c),
    cuantas(c),
    c.guia ? `Usó la guía «${c.guia}».` : "No usó ninguna guía de venta.",
    priorizo(c.priorizo),
  ].filter((f): f is string => f !== null);
}
