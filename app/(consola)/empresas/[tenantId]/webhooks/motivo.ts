/** Lo que la API acepta como motivo de una baja (`DarDeBajaDto`): 3 a 200 caracteres. */
export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 200;

/** El motivo sin espacios de los bordes, o `null` si no cumple. Una baja sin motivo no sirve el día que alguien pregunta. */
export function motivoValido(crudo: string): string | null {
  const motivo = crudo.trim();
  return motivo.length >= MOTIVO_MIN && motivo.length <= MOTIVO_MAX ? motivo : null;
}

/**
 * El aviso de lo que pasó, leído de `?baja=`. Sólo se acepta un entero chico (lo que escribe la acción): cualquier
 * otra cosa en la URL no dibuja nada.
 */
export function avisoDeBaja(baja: string | undefined): string | null {
  if (!/^\d{1,6}$/.test(baja ?? "")) return null;
  const n = Number(baja);
  if (n === 0) return "Endpoint dado de baja. No había entregas para cancelar.";
  return `Endpoint dado de baja. ${n === 1 ? "1 entrega cancelada" : `${n} entregas canceladas`}.`;
}
