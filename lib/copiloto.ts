/**
 * Lo que comparten la página del copiloto (iframe de la Dashboard App de Chatwoot) y sus pruebas. Va al navegador: sin `server-only`.
 *
 * Chatwoot v4.18 sólo habla UN mensaje con el iframe: `chatwoot-dashboard-app:fetch-info`, y contesta `appContext`. No hay mensaje para
 * escribir en el cuadro de respuesta (spike C11), así que el copiloto ofrece «Copiar» y «Enviar», nunca «Insertar».
 */

export type ContextoChatwoot = { cuenta: number; cwId: number; agente: number };

const entero = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

/**
 * El `appContext` de Chatwoot, o `null`. Acepta sólo `ev.origin === origenPermitido` (y uno vacío no permite a nadie) y `data` como
 * string JSON u objeto con `event === 'appContext'`. Los ids salen de `conversation.account_id`, `conversation.id` y `currentAgent.id`.
 * Nada de esto autentica: la API cruza los tres ids con la sesión de Conecta.
 */
export function parsearContextoChatwoot(ev: MessageEvent, origenPermitido: string): ContextoChatwoot | null {
  if (!origenPermitido || ev.origin !== origenPermitido) return null;
  let data: unknown = ev.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof data !== "object" || data === null) return null;
  const msg = data as { event?: unknown; data?: { conversation?: { id?: unknown; account_id?: unknown }; currentAgent?: { id?: unknown } } };
  if (msg.event !== "appContext") return null;
  const cwId = entero(msg.data?.conversation?.id);
  const cuenta = entero(msg.data?.conversation?.account_id);
  const agente = entero(msg.data?.currentAgent?.id);
  return cwId && cuenta && agente ? { cuenta, cwId, agente } : null;
}

/**
 * Copia al portapapeles. `navigator.clipboard` no siempre está permitido dentro de un iframe (Chatwoot no deja poner `allow="clipboard-write"`
 * desde su API), así que si falla se prueba con un `textarea` y `execCommand('copy')`.
 */
export async function copiarTexto(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    // sigue con el fallback
  }
  const area = document.createElement("textarea");
  area.value = t;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  try {
    area.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

/** Lo que devuelve `GET /copiloto/conversaciones/:cw_id/contexto` (el saldo y el vendedor ya vienen filtrados por la API). */
export type ContextoCopiloto = {
  conecta: { resumenes: { fin: string | null; resumen: string; intencion: string | null; resultado: string }[] };
  erp: {
    cliente: { id: string; nombre: string; ruc_enmascarado: string | null; vendedor: string | null; ultima_compra: string | null; saldo: { saldo_pendiente: number; limite_credito: number | null; moneda: string } | null } | null;
    lead: { id: string; estado: string; vendedor: string | null } | null;
    pedidos: { codigo: string; fecha: string; estado: string; total: number; moneda: string }[];
    oportunidades: { titulo: string; etapa: string; valor: number | null }[] | null;
    ficha_path: string | null;
  } | null;
  aviso: "ERP_NO_DISPONIBLE" | "SIN_TECHO" | null;
  saldo_visible: boolean;
  ficha_url: string | null;
};

export type Sugerencia = { uso_id: string; texto: string; no_verificados: string[] };

/** Textos fijos de los avisos y errores de la página (nunca el cuerpo de la API). */
export const TEXTOS = {
  erpNoDisponible: "Datos del ERP no disponibles",
  sinTecho: "Se alcanzó el tope de IA del mes",
  fueraDelPlan: "El copiloto no está incluido en el plan.",
  claveRechazada: "La clave propia de IA de la empresa fue rechazada. Un administrador tiene que revisarla en Novasis Conecta.",
  sinAcceso: "Para usar el copiloto, pedile a un administrador que te dé acceso en Novasis Conecta.",
  topeDiario: "Llegaste al máximo de sugerencias de hoy.",
  envioEnCurso: "Ya se está enviando…",
  envioFallido: "No se pudo enviar, probá de nuevo",
  envioIncierto: "Pudo haberle llegado al cliente: revisá la conversación antes de repetirlo.",
  espera: "Hiciste muchos pedidos seguidos. Esperá un minuto y probá de nuevo.",
  noEncontrada: "No encontramos esa conversación. Recargá la página.",
  falloLlm: "No pudimos generar la sugerencia.",
  sinMensajes: "No hay mensajes recientes para preparar una respuesta.",
  confirmarEnvio: "¿Enviar este mensaje al cliente?",
  fueraDeVentana: "Pasaron más de 24 horas desde el último mensaje del cliente, o la conversación está cerrada: ya no se puede responder desde acá.",
} as const;

/** El texto que corresponde a una respuesta de error del copiloto (`codigo` del cuerpo y status). */
export function textoDeErrorCopiloto(status: number, codigo: string | null, porDefecto: string, accion: "contexto" | "enviar" = "contexto"): string {
  if (status === 404 && codigo === "COPILOTO_FUERA_DEL_PLAN") return TEXTOS.fueraDelPlan;
  // Un 404 al enviar es una conversación que ya no está, no un permiso que falte.
  if (status === 404) return accion === "enviar" ? TEXTOS.noEncontrada : TEXTOS.sinAcceso;
  if (status === 429 && codigo === "TOPE_DIARIO") return TEXTOS.topeDiario;
  if (status === 429) return TEXTOS.espera;
  if (status === 409 && codigo === "ENVIO_EN_CURSO") return TEXTOS.envioEnCurso;
  if (status === 409 && codigo === "ENVIO_INCIERTO") return TEXTOS.envioIncierto;
  if (status === 502 && codigo === "ENVIO_FALLIDO") return TEXTOS.envioFallido;
  if (status === 409 && codigo === "SIN_TECHO") return TEXTOS.sinTecho;
  if (status === 409 && codigo === "CLAVE_IA_RECHAZADA") return TEXTOS.claveRechazada;
  if (status === 409 && codigo === "MENSAJES_NO_DISPONIBLES") return TEXTOS.sinMensajes;
  if (status === 409 && codigo === "FUERA_DE_VENTANA") return TEXTOS.fueraDeVentana;
  return porDefecto;
}

/** Errores que no se arreglan reintentando (el copiloto fuera del plan, la clave propia rechazada): la pantalla deja de ofrecer sugerir. */
export function esBloqueoCopiloto(status: number, codigo: string | null): boolean {
  return (status === 404 && codigo === "COPILOTO_FUERA_DEL_PLAN") || (status === 409 && codigo === "CLAVE_IA_RECHAZADA");
}
