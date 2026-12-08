import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";

/** Lo que devuelve una acción de la consola a su diálogo: o salió bien (`ok`), o hay algo que decir (`error`). */
export type EstadoAccion = {
  ok?: boolean;
  /** El cambio se hizo, pero algo accesorio falló (ej. la bandeja de Chatwoot no se sincronizó): se muestra y no se cierra solo. */
  aviso?: string;
  error?: string;
  /** Un secreto de una sola vez (la contraseña generada). Sólo lo recibe quien llamó a la acción. */
  secreto?: string;
};

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sin sesión utilizable no se llama a la API: se vuelve a entrar. */
export async function exigirSesion(): Promise<void> {
  if (!(await leerSesion())) redirect("/entrar");
}

export function textoDe(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor : "";
}

/** Si la API dice que la bandeja (Chatwoot) no quedó sincronizada, el cambio igual se hizo: se avisa. */
export function avisoDeBandeja(cuerpo: unknown): string | undefined {
  const estado = typeof cuerpo === "object" && cuerpo !== null && "bandeja" in cuerpo ? (cuerpo as { bandeja: unknown }).bandeja : undefined;
  return estado === "error" ? "El cambio quedó hecho, pero no pudimos sincronizar la bandeja de la empresa (Chatwoot). Revisala desde la pestaña Bandeja." : undefined;
}
