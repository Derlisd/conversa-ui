/**
 * Lo que la persona escribió en el campo del techo -> lo que se manda a la API, o el motivo del rechazo.
 *
 * - Vacío = `null` = sin techo. `0` también es sin techo (`esIlimitado` en la API: `null` o `0`), así que
 *   se manda tal cual: este módulo no lo reinterpreta ni lo convierte en otra cosa.
 * - Un negativo se rechaza ACÁ, antes de mandarlo (la API lo rechazaría igual, con otro mensaje).
 * - Sólo dígitos: nada de decimales, notación científica ni separadores. El tope es el de la columna (`Int`).
 */
export const TECHO_MAXIMO = 2_147_483_647;

export type TechoLeido = { ok: true; valor: number | null } | { ok: false; error: string };

export function leerTecho(crudo: string): TechoLeido {
  const texto = crudo.trim();
  if (texto === "") return { ok: true, valor: null };
  if (/^-\s*\d/.test(texto)) return { ok: false, error: "El techo no puede ser negativo. Para no poner techo, dejá el campo vacío." };
  if (!/^\d+$/.test(texto)) return { ok: false, error: "Escribí un número entero de mensajes, sin puntos ni letras. Vacío es sin techo." };
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor > TECHO_MAXIMO) return { ok: false, error: "Ese techo es demasiado grande." };
  return { ok: true, valor };
}
