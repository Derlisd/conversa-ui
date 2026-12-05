"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { elegidos, texto, UUID } from "@/lib/formulario";
import { leerSesion } from "@/lib/sesion";
import { EVENTOS } from "./catalogo";

/**
 * Registrar y quitar endpoints de webhook saliente de la propia empresa. Reglas del archivo:
 * - **El secreto de firma existe en claro sólo en la respuesta del POST de creación**; se devuelve UNA vez (`creado.secreto`)
 *   para mostrarlo. No se guarda, no se loguea, no va a la URL, y la lista se relee sin él.
 * - Los textos de error son propios, por status: ni el cuerpo de la API ni lo escrito vuelven al navegador.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8). La empresa la pone la sesión, no la URL.
 */
export type EstadoWebhook = { error?: string; creado?: { url: string; secreto: string } };

export async function crearWebhookAction(_previo: EstadoWebhook, formData: FormData): Promise<EstadoWebhook> {
  if (!(await leerSesion())) redirect("/entrar");

  const url = texto(formData, "url").trim();
  if (!url) return { error: "Escribí la URL de tu endpoint, por ejemplo https://tuservicio.com/hook." };
  const eventos = elegidos(formData, "eventos", EVENTOS.map((e) => e.valor));
  if (eventos.length === 0) return { error: "Elegí al menos un evento: un endpoint sin eventos nunca recibiría nada." };

  let respuesta: { url?: unknown; secreto?: unknown };
  try {
    respuesta = await apiFetch<{ url?: unknown; secreto?: unknown }>("/mi-empresa/webhooks-salientes", {
      method: "POST",
      body: JSON.stringify({ url, eventos }),
    });
  } catch (error) {
    return { error: mensajeDeError(error) };
  }
  if (typeof respuesta.secreto !== "string" || !respuesta.secreto) return { error: "No pudimos registrar el endpoint ahora. Probá de nuevo en un momento." };
  revalidatePath("/webhooks");
  return { creado: { url: typeof respuesta.url === "string" ? respuesta.url : url, secreto: respuesta.secreto } };
}

/** Quita un endpoint (se borra, con sus entregas). Uno que ya no está (404) no es un error: la lista se relee. */
export async function quitarWebhookAction(webhookId: string): Promise<void> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(webhookId)) return;
  try {
    await apiFetch(`/mi-empresa/webhooks-salientes/${webhookId}`, { method: "DELETE" });
  } catch (error) {
    if (!(error instanceof ErrorApi && error.status === 404)) throw error;
  }
  revalidatePath("/webhooks");
}

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 409) {
      return "Ya registraste un endpoint con esa URL. Quitalo antes de registrarlo de nuevo: el secreto de uno ya creado no se puede volver a mostrar.";
    }
    if (error.status === 400) {
      return "No se registró el endpoint: la URL tiene que ser https://, pública y sin usuario ni contraseña, y si tu empresa tiene hosts permitidos, su host tiene que estar en esa lista.";
    }
    if (error.status === 429) return "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";
  }
  return "No pudimos registrar el endpoint ahora. Probá de nuevo en un momento.";
}
