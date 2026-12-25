/** Lectura de un `FormData` en las Server Actions del panel: nada de lo que llega del navegador se da por bueno. */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El valor de un campo de texto; si falta o es un archivo, "". */
export function texto(formData: FormData, nombre: string): string {
  const valor = formData.get(nombre);
  return typeof valor === "string" ? valor : "";
}

/** Los valores marcados de un grupo de casillas, SÓLO los que están en `permitidos` y sin repetir, en el orden de `permitidos`. */
export function elegidos<T extends string>(formData: FormData, nombre: string, permitidos: readonly T[]): T[] {
  const marcados = new Set(formData.getAll(nombre).filter((v): v is string => typeof v === "string"));
  return permitidos.filter((p) => marcados.has(p));
}

/**
 * Cómo salió una acción destructiva (quitar, revocar), para que `ConfirmarAccion` lo diga en la ficha: `error` (no se hizo) o
 * `hecho` (se hizo, o ya estaba hecho). Nunca lleva un mensaje de la API. `recargar`: solo se arregla recargando la página.
 */
export type EstadoAccion = { error?: string; hecho?: string; recargar?: boolean };
