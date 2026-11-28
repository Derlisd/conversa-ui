/** El tope del reintento en lote de la API (`MAX_ENTREGAS_POR_LOTE`): más ids que esto dan 400. */
export const TOPE_LOTE = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Qué ids se mandan de verdad. Los repetidos y los que no son UUID se descartan, y si quedan más que el
 * tope se mandan los PRIMEROS `TOPE_LOTE`: `omitidas` es lo que no se manda, para que el botón y el aviso
 * puedan decirlo en vez de prometer más de lo que hacen.
 */
export function prepararLote(ids: string[]): { enviar: string[]; omitidas: number } {
  const validos = [...new Set(ids.filter((id) => UUID.test(id)))];
  return { enviar: validos.slice(0, TOPE_LOTE), omitidas: Math.max(0, validos.length - TOPE_LOTE) };
}
