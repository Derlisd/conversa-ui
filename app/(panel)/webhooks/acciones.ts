"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { borrarDelPanel } from "@/lib/accion-destructiva";
import { elegidos, texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { leerMisWebhooks } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";
import { EVENTOS } from "./catalogo";

/**
 * Registrar y quitar endpoints de webhook saliente de la propia empresa. Reglas del archivo:
 * - **El secreto de firma existe en claro sólo en la respuesta del POST de creación**; se devuelve UNA vez (`creado.secreto`)
 *   para mostrarlo. No se guarda, no se loguea, no va a la URL, y la lista se relee sin él.
 * - Los textos de error son propios, por status: ni el cuerpo de la API ni lo escrito vuelven al navegador.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8). La empresa la pone la sesión, no la URL.
 */
export type EstadoWebhook = { error?: string; recargar?: boolean; creado?: { url: string; secreto: string } };

export async function crearWebhookAction(persona: string, _previo: EstadoWebhook, formData: FormData): Promise<EstadoWebhook> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;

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
    if (error instanceof ErrorApi && error.status === 409) return { error: await textoDeDuplicado(url) };
    return { error: mensajeDeError(error) };
  }
  if (typeof respuesta.secreto !== "string" || !respuesta.secreto) return { error: "No pudimos registrar el endpoint ahora. Probá de nuevo en un momento." };
  revalidatePath("/webhooks");
  return { creado: { url: typeof respuesta.url === "string" ? respuesta.url : url, secreto: respuesta.secreto } };
}

/** Quita un endpoint (se borra, con sus entregas). Uno que ya no está (404) no es un error: la lista se relee y se dice. */
export async function quitarWebhookAction(persona: string, webhookId: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(webhookId)) return { error: "Ese endpoint no es válido." };
  return borrarDelPanel({
    ruta: `/mi-empresa/webhooks-salientes/${webhookId}`,
    revalidar: "/webhooks",
    hecho: "Quitaste el endpoint: dejamos de avisarle.",
    yaNoEstaba: "Ese endpoint ya no estaba en la lista.",
    fallo: "No pudimos quitar el endpoint ahora. Probá de nuevo en un momento.",
    // La API no deja borrar uno que dimos de baja nosotros (deuda 30). La ficha no ofrece "Quitar" sobre esos, así que
    // esto sólo pasa con la página vieja: se dio de baja después de dibujarla. Texto propio, no el de la API.
    conflicto: "Ese endpoint lo dimos de baja nosotros mientras tenías la página abierta, y no se puede quitar desde acá. Ya actualizamos la lista.",
  });
}

/**
 * El 409 de crear dice "ya hay un endpoint con esa URL". La salida que la pantalla ofrecía —"quitalo antes"— es falsa cuando el
 * duplicado es uno que NOSOTROS dimos de baja: la pantalla no ofrece quitarlo (deuda 30), así que mandaba a la persona a un
 * callejón sin salida, con dos mensajes de la misma pantalla contradiciéndose. Por eso se releen los endpoints (el mismo patrón
 * que `renovarCredencialesAction`: leer el recurso antes de elegir el texto) y se dice la verdad de ESE duplicado.
 *
 * Si la relectura falla (cualquier cosa que no sea un 403, que va a `/sin-acceso`), se cae al texto de siempre: es lo que se sabe.
 */
async function textoDeDuplicado(url: string): Promise<string> {
  const normal = "Ya registraste un endpoint con esa URL. Quitalo antes de registrarlo de nuevo: el secreto de uno ya creado no se puede volver a mostrar.";
  try {
    const duplicado = (await leerMisWebhooks()).find((w) => w.url === url);
    if (duplicado && duplicado.baja_en !== null) {
      return "Esa URL ya la usó un endpoint que nosotros dimos de baja, y no se puede quitar desde acá. Para seguir, registrá otra URL (por ejemplo, con otra ruta).";
    }
  } catch (error) {
    unstable_rethrow(error); // el 403 de la relectura es un `redirect("/sin-acceso")`: no se traga
  }
  return normal;
}

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 400) {
      return "No se registró el endpoint: la URL tiene que ser https://, pública y sin usuario ni contraseña, y si tu empresa tiene hosts permitidos, su host tiene que estar en esa lista.";
    }
    if (error.status === 429) return "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";
  }
  return "No pudimos registrar el endpoint ahora. Probá de nuevo en un momento.";
}
