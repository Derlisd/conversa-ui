/**
 * Hasta dónde llega una opción según los canales de la empresa. Sin `server-only`: lo usan los formularios. Las reglas son las
 * de la API (`canales/proveedores/capacidades.ts`, `bot/datos-cliente.ts`).
 */
export type CanalDeLaEmpresa = { tipo: string; proveedor: string };

/** El bot atiende desde el comienzo solo en estos (`nace_en_bot`). */
const CON_BOT = ["META_CLOUD", "META_INSTAGRAM", "META_MESSENGER"];
export const canalesDelBot = (canales: CanalDeLaEmpresa[]) => canales.filter((c) => CON_BOT.includes(c.proveedor));
export const tieneWhatsApp = (canales: CanalDeLaEmpresa[]) => canales.some((c) => c.tipo === "WHATSAPP");
/** El bot solo atiende por Instagram o Messenger: ahí no hay teléfono ni ubicación de WhatsApp. */
export const soloSinTelefono = (canales: CanalDeLaEmpresa[]) => {
  const bot = canalesDelBot(canales);
  return bot.length > 0 && bot.every((c) => c.tipo === "INSTAGRAM" || c.tipo === "MESSENGER");
};
