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
  /** Material del que salió la respuesta, y el fragmento textual que la respalda. */
  fuente: string | null;
  cita: string | null;
  /** La página ahora dice otra cosa; `respuesta: null` = ya no lo dice. */
  cambio: { respuesta: string | null; cita: string | null; en: string } | null;
};
export type Material = {
  id: string;
  tipo: "WEB" | "ARCHIVO" | "TEXTO";
  nombre: string;
  estado: "LEYENDO" | "LISTA" | "ERROR";
  error: string | null;
  temas: number;
  paginas: number | null;
  recortado: boolean;
  leido_en: string | null;
  releer: boolean;
  revisar: boolean;
  revisada_en: string | null;
  revision_error: string | null;
};
export type EstadoAprender = "LISTA" | "ANALIZANDO" | "SIN_PRESUPUESTO" | "NO_DISPONIBLE";
export type AprenderPanel = { estado: EstadoAprender; nuevas: number; pendientes: Aprendizaje[]; resueltos: Aprendizaje[]; cambios: Aprendizaje[]; fuentes: Material[]; informacion: { usados: number; maximo: number } };

export type AceptarAprendizaje = { tipo: "DATO"; pregunta: string; respuesta: string } | { tipo: "REGLA"; regla: ReglaDelBot };

export const MAX_PREGUNTA_APRENDER = 200;
export const MAX_RESPUESTA_APRENDER = 600;

export const MAX_ARCHIVO_MB = 10;
export const MAX_TEXTO_PEGADO = 60_000;

export const ERROR_DE_MATERIAL: Record<string, string> = {
  NO_SE_PUDO_LEER: "No pudimos leer esa página. Revisá que la dirección abra en el navegador; si está bien, copiá el texto y pegalo.",
  SIN_TEXTO: "No encontramos texto ahí. Si la página se arma al abrirla, copiá el texto y pegalo.",
  SIN_PRESUPUESTO: "No queda presupuesto de IA este mes. Cuando haya, tocá «Reintentar».",
  NO_DISPONIBLE: "La lectura se cortó. Lo que ya encontró está en la lista; tocá «Reintentar» para seguir.",
};

export const preguntas = (n: number): string => (n === 1 ? "1 pregunta" : `${n} preguntas`);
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
