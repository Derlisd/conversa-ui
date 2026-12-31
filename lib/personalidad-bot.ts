import type { Trato } from "./textos-bot";

export const MAX_NOMBRE_BOT = 30;
export const MAX_FRASE_BOT = 200;
export type TratoDelBot = "VOS" | "TU" | "USTED";
export type LargoDelBot = "BREVE" | "NORMAL" | "DETALLADO";
export type EmojisDelBot = "LIBRE" | "NO" | "POCOS" | "VARIOS";
/** Cómo suena el bot (`personalidad` de `/panel/bot`). `trato: null` = todavía manda lo que digan las instrucciones. */
export type PersonalidadDelBot = { nombre: string; trato: TratoDelBot | null; largo: LargoDelBot; emojis: EmojisDelBot; saludo: string; despedida: string };

export const TRATOS_DEL_BOT: { valor: TratoDelBot; etiqueta: string }[] = [
  { valor: "VOS", etiqueta: "De vos" },
  { valor: "TU", etiqueta: "De tú" },
  { valor: "USTED", etiqueta: "De usted" },
];
export const LARGOS_DEL_BOT: { valor: LargoDelBot; etiqueta: string }[] = [
  { valor: "BREVE", etiqueta: "Cortas: una o dos frases" },
  { valor: "NORMAL", etiqueta: "Normales" },
  { valor: "DETALLADO", etiqueta: "Detalladas: suma condiciones y plazos" },
];
export const EMOJIS_DEL_BOT: { valor: EmojisDelBot; etiqueta: string }[] = [
  { valor: "LIBRE", etiqueta: "Los decide el bot" },
  { valor: "NO", etiqueta: "Nunca" },
  { valor: "POCOS", etiqueta: "Uno por mensaje como mucho" },
  { valor: "VARIOS", etiqueta: "Seguido" },
];

export const DESDE_TRATO: Record<Trato, TratoDelBot> = { vos: "VOS", tú: "TU", usted: "USTED" };

export const conEmoji = (texto: string) => /(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator}{2}/u.test(texto);

/** Sin pregunta al final: después del saludo viene la respuesta a lo que ya preguntó. */
export const saludoSugerido = (p: Pick<PersonalidadDelBot, "nombre">): string =>
  p.nombre.trim() ? `¡Hola! Soy ${p.nombre.trim()}, asistente virtual. Gracias por escribirnos.` : "¡Hola! Gracias por escribirnos.";
export const despedidaSugerida = (p: Pick<PersonalidadDelBot, "trato">): string =>
  p.trato === "USTED" ? "¡Hasta pronto! Que tenga un buen día." : p.trato === "TU" ? "¡Hasta pronto! Que tengas un buen día." : "¡Hasta pronto! Que tengas un lindo día.";

export type Burbuja = { de: "cliente" | "bot"; texto: string };

/** Una charla de muestra que cambia al instante con lo elegido. La arma la pantalla: no es la IA ni usa datos de la empresa. */
export function charlaDeEjemplo(p: PersonalidadDelBot): Burbuja[] {
  const usted = p.trato === "USTED";
  const [podes, queres, te] = usted ? ["puede", "quiere", "le"] : p.trato === "TU" ? ["puedes", "quieres", "te"] : ["podés", "querés", "te"];
  const largo = {
    BREVE: "Sí, hacemos envíos.",
    NORMAL: `Sí, hacemos envíos. Si ${queres}, ${te} digo cuánto cuesta.`,
    DETALLADO: `Sí, hacemos envíos. El costo depende de la ciudad y la entrega se coordina después de confirmar el pedido. También ${podes} retirarlo en el local. Si ${queres}, ${te} digo cuánto cuesta.`,
  }[p.largo];
  const emoji = (e: string) => (p.emojis === "VARIOS" || p.emojis === "POCOS" ? ` ${e}` : "");
  const limpio = (t: string) => (p.emojis === "NO" ? t.replace(/\s*(?:\p{Regional_Indicator}{2}|(?![©®™])\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}\u200D]*)+/gu, "").trim() : t);
  const saludo = p.saludo.trim() || (p.nombre.trim() ? `¡Hola! Soy ${p.nombre.trim()}.` : "¡Hola!");
  const yaLleva = p.emojis === "POCOS" && conEmoji(saludo);
  return [
    { de: "cliente", texto: "Hola, ¿hacen envíos?" },
    { de: "bot", texto: limpio(`${saludo} ${largo}${yaLleva ? "" : emoji("🚚")}`) },
    { de: "cliente", texto: "Listo, gracias. Chau" },
    { de: "bot", texto: limpio(p.despedida.trim() || `¡Gracias${usted ? " a usted" : ""}!${emoji("😊")}`) },
  ];
}

/** `undefined`: el formulario no la trae (una API vieja). */
export function leerPersonalidadDelFormulario(formData: FormData): { error: string } | { valor: PersonalidadDelBot | undefined } {
  const crudo = formData.get("personalidad");
  if (typeof crudo !== "string") return { valor: undefined };
  try {
    const p = JSON.parse(crudo) as PersonalidadDelBot;
    if ([p.nombre, p.saludo, p.despedida].some((t) => typeof t !== "string")) throw new Error();
    if (p.nombre.length > MAX_NOMBRE_BOT) return { error: `El nombre del bot puede tener hasta ${MAX_NOMBRE_BOT} caracteres.` };
    if (p.saludo.length > MAX_FRASE_BOT || p.despedida.length > MAX_FRASE_BOT) return { error: `El saludo y la despedida pueden tener hasta ${MAX_FRASE_BOT} caracteres.` };
    return { valor: p };
  } catch {
    return { error: "No pudimos leer la personalidad del bot. Recargá la página y probá de nuevo." };
  }
}
