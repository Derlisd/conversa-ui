export type EstadoPunto = "FRENA" | "ARREGLAR" | "MEJORAR" | "BIEN" | "APAGADO";

export interface PuntoDiagnostico {
  clave: string;
  estado: EstadoPunto;
  titulo: string;
  detalle: string;
  ir: string | null;
}

/** `GET /panel/bot/diagnostico`. */
export interface Diagnostico {
  estado: "APAGADO" | "NO_RESPONDE" | "CON_PROBLEMAS" | "SIN_CONFIRMAR" | "FUNCIONA";
  puntos: PuntoDiagnostico[];
  sin_revisar: string[];
  actividad: { respondio: number; paso_a_persona: number; ultima_respuesta_en: string | null };
}

/** A dónde lleva el botón de cada punto. Un destino que esta versión no conoce queda sin botón. */
const DESTINOS: Record<string, { texto: string; href: string }> = {
  ACTIVAR: { texto: "Prender el bot", href: "#bot-estado" },
  HORARIO: { texto: "Cargar el horario", href: "#bot-estado" },
  INFORMACION: { texto: "Completar la información", href: "#bot-sabe" },
  REGLAS: { texto: "Ver las reglas", href: "#bot-reglas" },
  HERRAMIENTAS: { texto: "Ver las herramientas", href: "#bot-herramientas" },
  FOTOS: { texto: "Cambiar el máximo", href: "#bot-fotos" },
  HABILIDADES: { texto: "Ver las habilidades", href: "#bot-habilidades" },
  APRENDER: { texto: "Revisar", href: "/bot/aprender" },
  GUIA: { texto: "Ver la guía", href: "/bot/guia" },
  CANALES: { texto: "Ver los canales", href: "/canales" },
  COSTOS: { texto: "Ver los costos", href: "/costos" },
  CRM: { texto: "Ir a Integración CRM", href: "/integracion-crm" },
  RECORDATORIOS: { texto: "Ver los recordatorios", href: "/seguimientos" },
  RUTEO: { texto: "Configurar el reparto", href: "/ruteo" },
  EQUIPOS: { texto: "Ver los equipos", href: "/ruteo/equipos" },
};

export const destinoDe = (ir: string | null) => (ir !== null && Object.hasOwn(DESTINOS, ir) ? DESTINOS[ir] : null);

/** Lo que falta mirar del dato: con una forma que no se entiende, no se muestra nada. */
export const esDiagnostico = (d: unknown): d is Diagnostico =>
  !!d && typeof d === "object" && Array.isArray((d as Diagnostico).puntos) && Array.isArray((d as Diagnostico).sin_revisar) && !!(d as Diagnostico).actividad;
