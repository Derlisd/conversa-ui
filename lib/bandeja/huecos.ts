/** Los huecos que deja la IA para que los complete una persona: «[confirmar: plazo de entrega]», también sin los dos puntos o solo. */
export type Hueco = { inicio: number; fin: number; /** Qué falta, si lo dice. */ falta: string | null };

const HUECO = /\[\s*confirmar(?![\p{L}\p{N}_])([^[\]]*)\]/giu;

export const huecosDe = (texto: string): Hueco[] =>
  [...texto.matchAll(HUECO)].map((m) => ({ inicio: m.index, fin: m.index + m[0].length, falta: m[1].replace(/^[\s:,–—-]+/, "").replace(/\s+/g, " ").trim() || null }));

/** Qué falta, para decirlo: «plazo de entrega, precio». */
export const queFalta = (huecos: Hueco[]): string => [...new Set(huecos.map((h) => h.falta ?? "el dato marcado con [confirmar]"))].join(", ");

export const avisoDeHuecos = (huecos: Hueco[]): string => `Todavía no se puede enviar. Falta completar: ${queFalta(huecos)}.`;
