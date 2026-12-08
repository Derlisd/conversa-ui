import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";

/** Lo que devuelve una acción de la consola a su diálogo: o salió bien (`ok`), o hay algo que decir (`error`). */
export type EstadoAccion = {
  ok?: boolean;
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
