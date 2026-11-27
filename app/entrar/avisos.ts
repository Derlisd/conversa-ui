/**
 * Los avisos con los que se vuelve al primer paso desde el segundo. Viajan en
 * la URL como un código y se traducen a texto en `app/entrar/page.tsx`: nunca
 * se manda un texto en la URL (sería un mensaje elegible por un tercero).
 */
export const AVISOS = {
  vencido: "El paso de elegir empresa venció (dura cinco minutos). Entrá de nuevo.",
  "empresa-no-disponible": "Esa empresa ya no está disponible. Entrá de nuevo.",
  error: "No pudimos terminar de entrar. Probá de nuevo en un momento.",
} as const;
export type CodigoAviso = keyof typeof AVISOS;
