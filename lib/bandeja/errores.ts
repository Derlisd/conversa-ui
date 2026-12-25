/** Lo que el reenvío deja pasar de un error de la API, además de `codigo` y `message`. */
export const CAMPOS_DE_ERROR = [
  "conversacion_id",
  "autor_nombre",
  "hace_s",
  "ultimo_entrante_id",
  "asignado_a",
  "asignado_nombre",
  "estado",
  "vence_en",
  "accion",
] as const;

export const ARCHIVO_DEMASIADO_GRANDE = "El archivo es demasiado grande.";

export type ExtraDeError = {
  conversacion_id?: string;
  autor_nombre?: string | null;
  hace_s?: number;
  ultimo_entrante_id?: string | null;
  asignado_a?: string | null;
  asignado_nombre?: string | null;
  estado?: string;
  vence_en?: string | null;
  accion?: string;
};

export class ErrorBandeja extends Error {
  constructor(
    /** El status HTTP; 0 = sin red. */
    readonly status: number,
    readonly codigo: string | null,
    message: string,
    readonly extra: ExtraDeError = {},
    /** Cuánto pidió esperar la API antes de insistir (`Retry-After`). */
    readonly esperaMs = 0,
  ) {
    super(message);
    this.name = "ErrorBandeja";
  }
}

/** `sin_respuesta`: la API no contesta (sin red, o lo dice el reenvío). `interna`: contestó, pero falló con eso que se pidió. */
export type Falla = "sin_respuesta" | "interna";
export function fallaDe(e: unknown): Falla | undefined {
  if (!(e instanceof ErrorBandeja)) return undefined;
  if ([0, 502, 503, 504].includes(e.status)) return "sin_respuesta";
  return e.status >= 500 ? "interna" : undefined;
}

const GENERICO = "Algo salió mal. Probá de nuevo.";

/** El texto para la pantalla. Los mensajes técnicos (429 y 500) no se muestran. */
export function mensajeDeError(e: unknown): string {
  if (!(e instanceof ErrorBandeja)) return GENERICO;
  if (e.status === 0) return "Sin conexión. Probá de nuevo.";
  if (e.status === 401) return "Tu sesión venció. Volvé a entrar.";
  if (e.status === 429) return "Demasiados pedidos seguidos. Esperá un momento y probá de nuevo.";
  if (e.status === 500) return GENERICO;
  // La API que está corriendo es de antes y no conoce esa ruta.
  if (e.status === 404 && /^Cannot [A-Z]+ \//.test(e.message)) return "Esto todavía no está disponible. Probá más tarde.";
  return e.message || (e.status === 413 ? ARCHIVO_DEMASIADO_GRANDE : GENERICO);
}
