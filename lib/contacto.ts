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

type Rastro = {
  estado: string;
  contacto: { nombre: string | null; telefono?: string | null; telefono_e164?: string | null; usuario_red?: string | null; borrado?: boolean };
  ultimo_mensaje?: { borrado?: boolean } | null;
};

/**
 * ¿A esta persona se le borraron los datos? Si la API lo dice (`contacto.borrado`), manda eso. Una API anterior no lo manda: se
 * reconoce por cómo queda (sin nombre, teléfono ni usuario, la conversación cerrada y sus mensajes borrados).
 */
export function datosBorrados({ estado, contacto: c, ultimo_mensaje: ultimo }: Rastro): boolean {
  if (typeof c.borrado === "boolean") return c.borrado;
  return estado === "CERRADA" && Boolean(ultimo?.borrado) && !c.nombre && !c.telefono && !c.telefono_e164 && !c.usuario_red;
}

/** El nombre de quien está en una conversación de la bandeja (de la lista o del detalle). */
export function nombreDeConversacion(f: Rastro & { canal?: { tipo?: string } | null }): string {
  const { nombre, telefono, telefono_e164 } = f.contacto;
  return datosBorrados(f) ? DATOS_BORRADOS : nombreDeContacto({ nombre, telefono: telefono ?? telefono_e164 }, f.canal?.tipo);
}
