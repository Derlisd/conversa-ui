/**
 * En cuántos mensajes sale un texto en un canal con tope en bytes. Es el mismo corte que hace la API (`conversaciones/partir-texto`):
 * si cambia allá, cambia acá, o el aviso miente.
 */
const UTF8 = new TextEncoder();
const bytes = (s: string): number => UTF8.encode(s).length;

/** Dónde conviene cortar, del mejor al peor: entre párrafos, entre oraciones, entre renglones. Entre palabras, si nada de eso queda cerca del final. */
const CORTES = [/\n\s*\n/g, /[.!?…]+["»”)]*\s+(?=[\p{Lu}\p{N}¿¡"«“(\p{Extended_Pictographic}])/gu, /\n/g];

/** Hasta dónde entra `texto` sin partir una letra ni un emoji compuesto. Si ni el primero entra, se corta entre códigos. */
function loQueEntra(texto: string, max: number): number {
  let usados = 0;
  let fin = 0;
  for (const { segment, index } of new Intl.Segmenter("es", { granularity: "grapheme" }).segment(texto)) {
    usados += bytes(segment);
    if (usados > max) break;
    fin = index + segment.length;
  }
  if (fin > 0) return fin;
  usados = 0;
  for (const codigo of texto) {
    usados += bytes(codigo);
    if (usados > max && fin > 0) break;
    fin += codigo.length;
  }
  return fin;
}

function mejorCorte(texto: string, fin: number): number {
  const trozo = texto.slice(0, fin);
  for (const corte of CORTES) {
    const ultimo = [...texto.slice(0, fin + 2).matchAll(corte)].map((m) => m.index + m[0].trimEnd().length).filter((i) => i <= fin).at(-1);
    if (ultimo && ultimo >= fin / 2) return ultimo;
  }
  if (/\s/.test(texto[fin] ?? "")) return fin;
  const espacio = trozo.search(/\s\S*$/);
  return espacio > 0 ? espacio : fin;
}

const ENLACE = /(?:https?:\/\/|www\.)\S+/gi;

/** Un enlace que no entra en un mensaje: la API no lo parte, porque cortado no sirve, y el envío falla. */
export const enlaceQueNoEntra = (texto: string, max: number | null | undefined): boolean => !!max && (texto.match(ENLACE) ?? []).some((e) => bytes(e) > max);

export function cuantosMensajes(texto: string, max: number | null | undefined): number {
  if (!max || bytes(texto) <= max || !texto.trim() || enlaceQueNoEntra(texto, max)) return 1;
  let partes = 0;
  let resto = texto.trim();
  while (bytes(resto) > max) {
    resto = resto.slice(mejorCorte(resto, loQueEntra(resto, max))).trimStart();
    partes++;
  }
  return resto ? partes + 1 : partes;
}
