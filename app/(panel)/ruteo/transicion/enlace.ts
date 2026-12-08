/** El enlace `wa.me` con otro texto precargado: la base (el número) se conserva y el texto va url-encoded. */
export function enlaceConTexto(enlace: string, texto: string): string {
  const base = enlace.split("?")[0];
  return `${base}?text=${encodeURIComponent(texto)}`;
}

/** La respuesta automática con el enlace actual en lugar del que vino de la API (si el texto del enlace se editó). */
export function respuestaConEnlace(respuesta: string, enlaceOriginal: string, enlaceNuevo: string): string {
  return enlaceOriginal && respuesta.includes(enlaceOriginal) ? respuesta.split(enlaceOriginal).join(enlaceNuevo) : respuesta;
}

/** Los pasos para cargar la respuesta automática en WhatsApp Business (§10.1). */
export const PASOS_WHATSAPP_BUSINESS = [
  "Abrí WhatsApp Business en el teléfono del vendedor. Si usa WhatsApp común, primero tiene que pasarse a WhatsApp Business: es gratis y conserva los chats.",
  "Entrá a Herramientas para la empresa → Mensaje de ausencia.",
  "Pegá la respuesta automática de arriba.",
  "Elegí «Enviar siempre» y guardá.",
  "Cuando termine la transición, volvé acá y sacá la respuesta automática en la fecha de fin sugerida.",
] as const;
