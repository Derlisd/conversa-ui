/**
 * La nota que deja el bot al derivar trae el motivo (que ya se dice aparte) y las herramientas que usó, con sus nombres internos
 * («derivar_a_humano (ok)»). Acá queda solo lo que le sirve a quien atiende; `null` si no queda nada.
 */
const DE_LA_DERIVACION = /^Derivada por el bot:/;
const SOBRA = /^(?:Derivada por el bot|Consultas del bot):/;

export function notaLegible(nota: string | null): string | null {
  if (!nota?.trim()) return null;
  if (!DE_LA_DERIVACION.test(nota.trim())) return nota.trim();
  const limpia = nota
    .split("\n")
    .filter((l) => !SOBRA.test(l.trim()))
    .join("\n")
    .trim();
  return limpia || null;
}
