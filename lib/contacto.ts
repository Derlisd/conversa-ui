/**
 * Cómo se llama un contacto en pantalla: el único lugar donde se decide. Instagram y Messenger no dan teléfono, y el nombre puede
 * tardar o no llegar nunca.
 */
/** Lo que se dice de una persona a la que se le borraron los datos: nunca su clave interna (`borrado:<uuid>`). */
export const DATOS_BORRADOS = "Datos borrados";

export function nombreDeContacto(c: { nombre: string | null; telefono?: string | null; correo?: string | null }, tipoDeCanal?: string): string {
  if (c.telefono?.startsWith("borrado:") || c.correo?.startsWith("borrado:")) return DATOS_BORRADOS;
  return c.nombre?.trim() || c.telefono || c.correo || SIN_NOMBRE[tipoDeCanal ?? ""] || "Sin nombre";
}

const SIN_NOMBRE: Record<string, string> = { INSTAGRAM: "Cliente de Instagram", MESSENGER: "Cliente de Messenger" };

/** El `@usuario` de la red, si se conoce: va donde iría el teléfono. */
export function usuarioDeRed({ usuario_red }: { usuario_red?: string | null }): string | null {
  return usuario_red ? `@${usuario_red.replace(/^@+/, "")}` : null;
}
