"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { borrarDelPanel } from "@/lib/accion-destructiva";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { leerSesion } from "@/lib/sesion";

/**
 * Agregar y quitar hosts de la lista de destinos permitidos de la propia empresa. La API normaliza (minúsculas, sin espacios)
 * y valida el formato; acá sólo se decide el texto del error por el status. Un host repetido no es un error (la API devuelve el
 * existente). La empresa la pone la sesión (R8), no la URL.
 */
export type EstadoHost = { error?: string; agregado?: string };

export async function agregarHostAction(_previo: EstadoHost, formData: FormData): Promise<EstadoHost> {
  if (!(await leerSesion())) redirect("/entrar");
  const host = texto(formData, "host").trim();
  if (!host) return { error: "Escribí el host que querés permitir, por ejemplo cdn.ejemplo.com." };

  let guardado: { host?: unknown };
  try {
    guardado = await apiFetch<{ host?: unknown }>("/hosts-permitidos", { method: "POST", body: JSON.stringify({ host }) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) {
      return { error: "Ese host no es válido: escribí sólo el nombre, sin https://, sin puerto, sin ruta y sin comodín (por ejemplo cdn.ejemplo.com)." };
    }
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: "No pudimos agregar el host ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/hosts");
  return { agregado: typeof guardado.host === "string" ? guardado.host : host.toLowerCase() };
}

/** Quita un host. Uno que ya no está (404) no es un error: la lista se relee y se dice. */
export async function quitarHostAction(hostId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(hostId)) return { error: "Ese host no es válido." };
  return borrarDelPanel({
    ruta: `/hosts-permitidos/${hostId}`,
    revalidar: "/hosts",
    hecho: "Quitaste el host de la lista.",
    yaNoEstaba: "Ese host ya no estaba en la lista.",
    fallo: "No pudimos quitar el host ahora. Probá de nuevo en un momento.",
  });
}
