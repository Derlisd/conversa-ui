/** Los huecos que deja la IA para que los complete una persona: «[confirmar: plazo de entrega]». */
export type Hueco = { inicio: number; fin: number; /** Qué falta, si lo dice. */ falta: string | null };

const COMIENZO = /\[\s*confirmar(?![\p{L}\p{N}_])(\s*:)?/giu;

/** Dónde cierra, contando los corchetes de adentro («talle [S/M]»). Sin cerrar, hasta el fin del renglón o el hueco que sigue. */
function finDe(texto: string, desde: number): { fin: number; cerrado: boolean } {
  let abiertos = 1;
  for (let i = desde; i < texto.length; i++) {
    if (texto[i] === "[") abiertos++;
    else if (texto[i] === "]" && --abiertos === 0) return { fin: i + 1, cerrado: true };
  }
  const resto = texto.slice(desde);
  const corte = resto.search(/\n|\[\s*confirmar(?![\p{L}\p{N}_])/iu);
  return { fin: corte < 0 ? texto.length : desde + corte, cerrado: false };
}

/** Con los dos puntos, siempre. Sin ellos («[confirmar precio]», «[confirmar]»), solo si el texto vino de la IA: una persona puede querer decir eso. */
export function huecosDe(texto: string, deIa = false): Hueco[] {
  const huecos: Hueco[] = [];
  for (const m of texto.matchAll(COMIENZO)) {
    if ((!m[1] && !deIa) || m.index < (huecos.at(-1)?.fin ?? 0)) continue;
    const desde = m.index + m[0].length;
    const { fin, cerrado } = finDe(texto, desde);
    const falta = texto.slice(desde, cerrado ? fin - 1 : fin).replace(/^[\s:,–—-]+/, "").replace(/\s+/g, " ").trim();
    huecos.push({ inicio: m.index, fin, falta: falta || null });
  }
  return huecos;
}

/** Qué falta, para decirlo: «plazo de entrega, precio». */
export const queFalta = (huecos: Hueco[]): string => [...new Set(huecos.map((h) => h.falta ?? "el dato marcado con [confirmar]"))].join(", ");

export const avisoDeHuecos = (huecos: Hueco[]): string => `Todavía no se puede enviar. Falta completar: ${queFalta(huecos)}.`;
