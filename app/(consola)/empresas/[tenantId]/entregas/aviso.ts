import { TOPE_LOTE } from "./lote";

/**
 * El aviso de lo que pasó, leído de `?r=`. Sólo se aceptan las dos formas que escriben las acciones
 * (`una` y `lote.R.N.O`, con enteros chicos): cualquier otra cosa en la URL no dibuja nada.
 */
export function textoDeAviso(r: string | undefined): string | null {
  if (r === "una") return "Entrega encolada: se está reintentando. Cuando termine, vuelve a aparecer acá si se rinde otra vez.";
  const m = /^lote\.(\d{1,3})\.(\d{1,3})\.(\d{1,6})$/.exec(r ?? "");
  if (!m) return null;
  const [reintentadas, noAplicables, omitidas] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const partes = [`${reintentadas === 1 ? "1 entrega encolada" : `${reintentadas} entregas encoladas`} para reintentar.`];
  if (noAplicables > 0) partes.push(`${noAplicables} ya no estaban rendidas, así que no se tocaron.`);
  if (omitidas > 0) partes.push(`Quedaron ${omitidas} sin mandar: el tope por pedido es ${TOPE_LOTE}. Volvé a apretar el botón para seguir con las demás.`);
  return partes.join(" ");
}
