/** Los pedidos de borrado de datos: el contrato de la API y cómo se dice en pantalla. Sin `server-only`: lo usan servidor y cliente. */
import type { ConfigListado } from "./listado";

export type EstadoPedido = "PENDIENTE" | "EN_PROCESO" | "COMPLETA" | "RECHAZADA";
export type OrigenPedido = "CHAT" | "EMPRESA" | "OPERADOR";
export type ParteQueFalta = "archivos" | "chatwoot" | "novasis" | "repaso";

export type Pedido = {
  id: string;
  codigo: string;
  origen: OrigenPedido;
  estado: EstadoPedido;
  recibido_en: string;
  resuelto_en: string | null;
  resuelto_por: string | null;
  completado_en: string | null;
  motivo_rechazo: { clave: string; texto: string } | null;
  falta: ParteQueFalta[];
  chatwoot_apagado: boolean;
  conversacion_id: string | null;
  canal: string | null;
  /** `null` desde que se borraron sus datos. */
  contacto: { id: string; nombre: string | null; telefono: string | null; correo: string | null; usuario_red: string | null } | null;
};
export type Alcance = { conversaciones: number; mensajes: number; archivos: number };
export type DetallePedido = Pedido & { alcance: Alcance | null };
export type BorradoDeContacto = { borrado_en: string | null; pedido: Pedido | null; alcance: Alcance | null };

/** Lista cerrada de la API: un motivo escrito a mano podría traer datos de la persona y el pedido queda para siempre. */
export const MOTIVOS_RECHAZO = [
  { clave: "NO_LO_PIDIO", texto: "La persona no quiso pedirlo o se arrepintió" },
  { clave: "NO_ES_LA_PERSONA", texto: "No se pudo comprobar que sea la dueña de los datos" },
  { clave: "TRAMITE_EN_CURSO", texto: "Hay una compra o un reclamo sin terminar" },
  { clave: "OBLIGACION_LEGAL", texto: "La ley obliga a conservar los datos por ahora" },
  { clave: "OTRO", texto: "Otro motivo" },
] as const;
export const esMotivo = (v: unknown): v is string => MOTIVOS_RECHAZO.some((m) => m.clave === v);

export const NOMBRE_ORIGEN: Record<OrigenPedido, string> = { CHAT: "Lo pidió por el chat", EMPRESA: "Lo empezó tu empresa", OPERADOR: "Lo hizo Novasis" };
export const ESTADOS_PEDIDO: Record<EstadoPedido, { texto: string; tono: "warn" | "info" | "ok" | "neutro" }> = {
  PENDIENTE: { texto: "Esperando tu decisión", tono: "warn" },
  EN_PROCESO: { texto: "Borrando", tono: "info" },
  COMPLETA: { texto: "Borrado", tono: "ok" },
  RECHAZADA: { texto: "Rechazado", tono: "neutro" },
};

export const CONFIG_BORRADOS: ConfigListado = {
  ordenes: ["recibido", "resuelto", "completado"],
  ordenDefecto: { orden: "recibido", dir: "desc" },
  filtros: { estado: Object.keys(ESTADOS_PEDIDO), origen: Object.keys(NOMBRE_ORIGEN) },
};

export const QUE_SE_BORRA =
  "Se borran sus mensajes, fotos, audios y documentos, las transcripciones, notas, resúmenes y carritos, y su nombre y teléfono. Las compras que ya hizo no se borran: quedan en el sistema de ventas. No se puede deshacer.";

const PARTES: Record<Exclude<ParteQueFalta, "repaso">, string> = {
  archivos: "los archivos (fotos, audios y documentos)",
  chatwoot: "la copia en Chatwoot",
  novasis: "la copia en Novasis",
};

const enumerar = (x: string[]) => (x.length < 2 ? (x[0] ?? "") : `${x.slice(0, -1).join(", ")} y ${x.at(-1)}`);

/** `chatwoot_apagado` sin definir: no se sabe (la consola del operador no siempre lo recibe), así que no se promete que salga solo. */
export function textoDeFalta({ falta, chatwoot_apagado }: { falta: ParteQueFalta[]; chatwoot_apagado?: boolean }): string | null {
  const partes = falta.flatMap((f) => (f === "repaso" ? [] : [PARTES[f]]));
  if (!partes.length) return falta.includes("repaso") ? "Falta una última revisión: se hace sola en unos minutos." : null;
  const cierre = chatwoot_apagado
    ? "La conexión con Chatwoot está apagada: avisale a Novasis para que la prenda."
    : chatwoot_apagado === undefined && falta.includes("chatwoot")
      ? "Se reintenta solo; si la conexión con Chatwoot está apagada, hay que prenderla."
      : "Se reintenta solo.";
  return `Falta borrar ${enumerar(partes)}. ${cierre}`;
}

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const alcanceEnPalabras = (a: Alcance): string =>
  enumerar([cuenta(a.conversaciones, "conversación", "conversaciones"), cuenta(a.mensajes, "mensaje", "mensajes"), cuenta(a.archivos, "archivo", "archivos")]);

/** Qué pasó con el aviso a la persona cuando se rechaza su pedido. */
export function textoDeRechazo(r: { aviso_enviado?: boolean; aviso_en_espera?: boolean }): string {
  if (r.aviso_en_espera) return "Rechazamos el pedido. Le avisamos a la persona apenas termine lo que está conversando con el bot.";
  if (r.aviso_enviado === false) return "Rechazamos el pedido, pero no pudimos avisarle a la persona. Respondele vos con el código del pedido.";
  return "Rechazamos el pedido y le avisamos a la persona.";
}
