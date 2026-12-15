/**
 * Días del ruteo (ausencias, fin de la transición, rangos del tablero). La empresa trabaja en hora de Paraguay (UTC-3, sin horario de
 * verano desde 2024): un «día» va de las 00:00:00-03:00 a las 23:59:59-03:00, y se manda SIEMPRE con ese desplazamiento, nunca en la zona del
 * servidor. Ida (`inicioDelDia`/`finDelDia`) y vuelta (`diaEnParaguay`) usan el mismo desplazamiento fijo, así que guardar sin tocar nada
 * no corre la fecha. Sin `server-only`: lo usan acciones (servidor) y formularios (cliente).
 */
const DESPLAZAMIENTO_MS = 3 * 60 * 60 * 1000;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** La hora cero de un día en Asunción (UTC-3), para armar un instante a partir de un día AAAA-MM-DD. */
export const MEDIANOCHE_ASUNCION = "T00:00:00-03:00";
export const esDia = (v: string): boolean => DIA.test(v) && !Number.isNaN(Date.parse(`${v}${MEDIANOCHE_ASUNCION}`));
export const inicioDelDia = (dia: string): string => new Date(`${dia}${MEDIANOCHE_ASUNCION}`).toISOString();
export const finDelDia = (dia: string): string => new Date(`${dia}T23:59:59-03:00`).toISOString();

/** El día (`AAAA-MM-DD`) que ese instante es en Paraguay; vacío si no es una fecha. */
export function diaEnParaguay(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t - DESPLAZAMIENTO_MS).toISOString().slice(0, 10);
}
