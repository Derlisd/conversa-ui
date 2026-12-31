import type { ReglaDelBot } from "./reglas-bot";

/** Un tema que el bot no supo responder (`GET /panel/bot/aprender`). Mismos topes que la API. */
export type Aprendizaje = {
  id: string;
  pregunta: string;
  tipo: "DATO" | "REGLA";
  /** Lo que respondió el equipo; `null`: la escribe la empresa. */
  respuesta: string | null;
  regla: ReglaDelBot | null;
  estado: "PENDIENTE" | "APLICADO" | "DESCARTADO";
  casos: number;
  casos_despues: number;
  ultimo_caso_en: string;
  conversaciones: string[];
};
export type EstadoAprender = "LISTA" | "ANALIZANDO" | "SIN_PRESUPUESTO" | "NO_DISPONIBLE";
export type AprenderPanel = { estado: EstadoAprender; nuevas: number; pendientes: Aprendizaje[]; resueltos: Aprendizaje[] };

export type AceptarAprendizaje = { tipo: "DATO"; pregunta: string; respuesta: string } | { tipo: "REGLA"; regla: ReglaDelBot };

export const MAX_PREGUNTA_APRENDER = 200;
export const MAX_RESPUESTA_APRENDER = 600;

export const enConversaciones = (n: number): string => (n === 1 ? "1 conversación" : `${n} conversaciones`);

/** Qué falta para poder agregarlo; `null` = nada. */
export function faltaParaAgregar(d: AceptarAprendizaje): string | null {
  if (d.tipo === "DATO") {
    if (!d.pregunta.trim()) return "Escribí la pregunta.";
    return d.respuesta.trim() ? null : "Escribí la respuesta: el bot la va a usar tal como la dejes.";
  }
  if (!d.regla.cuando.trim()) return "Completá cuándo se aplica.";
  return d.regla.accion === "RESPONDER" && !d.regla.texto.trim() ? "Escribí qué tiene que hacer el bot." : null;
}
