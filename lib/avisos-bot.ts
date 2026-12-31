/** `GET /panel/bot/avisos/activos`: algo del bot que funcionaba y dejó de funcionar. */
export interface AvisoBot {
  id: string;
  clave: string;
  gravedad: "FRENA" | "ARREGLAR";
  titulo: string;
  detalle: string;
  ir: string | null;
  desde: string;
}

/** `GET /panel/bot/avisos`. */
export interface AvisosBotPanel {
  por_email: boolean;
  /** Vacío: a los administradores. */
  emails: string[];
  administradores: string[];
  correo_disponible: boolean;
  historial: { id: string; titulo: string; desde: string; resuelta_en: string | null; recuperada: boolean; avisado: boolean }[];
}

export const MAX_EMAILS = 5;

const conLista = (d: unknown, campo: string): boolean => !!d && typeof d === "object" && Array.isArray((d as Record<string, unknown>)[campo]);
export const avisosDe = (d: unknown): AvisoBot[] => (conLista(d, "avisos") ? (d as { avisos: AvisoBot[] }).avisos : []);
export const esAvisosBotPanel = (d: unknown): d is AvisosBotPanel => ["emails", "administradores", "historial"].every((c) => conLista(d, c));

/** Los emails escritos en el campo, separados por coma, espacio o renglón. */
export const leerEmails = (texto: string): string[] => [...new Set(texto.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
