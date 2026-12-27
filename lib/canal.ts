/** Cómo se llama cada tipo de canal en la bandeja y en los paneles. */
const NOMBRE_CANAL: Record<string, string> = { WHATSAPP: "WhatsApp", INSTAGRAM: "Instagram", MESSENGER: "Messenger", SMS: "SMS", EMAIL: "Correo", WEBHOOK: "Webhook" };

export const nombreDeCanalCorto = (tipo: string): string => NOMBRE_CANAL[tipo] ?? tipo;
