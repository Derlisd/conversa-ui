import { AVISO_TEXTO } from "./costos";

/**
 * Avisos de gasto al 80 % y al 100 % (B15), tal como los da la API. La empresa solo recibe los cuatro primeros tipos y nunca una cifra;
 * los otros tres son de uso interno y solo los ve la consola del operador.
 */
export type TipoAvisoGasto = "CUPO" | "EXTRA" | "CLAVE_PROPIA" | "CLAVE_RECHAZADA" | "TECHO_INTERNO" | "PLAN_SIN_VERIFICAR" | "SIN_DATO";
export type AvisoGasto = { tipo: TipoAvisoGasto; umbral: 80 | 100; desde: string; visto: boolean };
export type AvisosDeEmpresa = { tenant_id: string; nombre: string; avisos: AvisoGasto[] };

/** Lo que dice la empresa (español rioplatense, sin cifras ni términos técnicos). */
export function textoParaEmpresa(a: Pick<AvisoGasto, "tipo" | "umbral">): string {
  switch (a.tipo) {
    case "CUPO": return AVISO_TEXTO.RESPUESTAS_INCLUIDAS(a.umbral);
    case "EXTRA": return AVISO_TEXTO.RESPUESTAS_EXTRA(a.umbral);
    case "CLAVE_PROPIA": return AVISO_TEXTO.CLAVE_PROPIA(a.umbral);
    case "CLAVE_RECHAZADA": return "Tu clave propia de IA fue rechazada: el asistente no puede usarla hasta que la revises.";
    default: return "";
  }
}

/** Lo que dice la consola: puede nombrar el techo interno, que la empresa nunca ve. */
export function textoParaOperador(a: Pick<AvisoGasto, "tipo" | "umbral">): string {
  switch (a.tipo) {
    case "CUPO": return a.umbral === 100 ? "Usó todas las respuestas incluidas en su plan." : "Usó el 80 % de las respuestas incluidas en su plan.";
    case "EXTRA": return a.umbral === 100 ? "Llegó al tope de respuestas extra del mes." : "Usó el 80 % de su tope de respuestas extra.";
    case "CLAVE_PROPIA": return a.umbral === 100 ? "Llegó al tope de gasto con su clave propia de IA." : "Usó el 80 % del tope de gasto con su clave propia de IA.";
    case "CLAVE_RECHAZADA": return "Su clave propia de IA fue rechazada.";
    case "TECHO_INTERNO": return a.umbral === 100 ? "Llegó al techo interno de gasto de IA." : "Usó el 80 % del techo interno de gasto de IA.";
    case "PLAN_SIN_VERIFICAR": return "Hace más de 7 días que no se puede verificar su plan: se aplica el último valor conocido.";
    case "SIN_DATO": return "Tiene consumos de IA sin importe este mes: el techo puede estar subestimado.";
  }
}

export const tonoDelAviso = (umbral: 80 | 100): "warn" | "bad" => (umbral === 100 ? "bad" : "warn");
