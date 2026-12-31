"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerEmails, MAX_EMAILS } from "@/lib/avisos-bot";
import { mensajeDe400 } from "@/lib/bot-cuerpo";
import { texto, type EstadoAccion } from "@/lib/formulario";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

const ESPERAR = "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";

/** A quién se le avisa si algo del bot deja de funcionar (`PUT /panel/bot/avisos`). */
export async function guardarAvisosBotAction(persona: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const emails = leerEmails(texto(formData, "emails"));
  if (emails.length > MAX_EMAILS) return { error: `Podés poner hasta ${MAX_EMAILS} emails.` };
  try {
    await apiFetch("/panel/bot/avisos", { method: "PUT", body: JSON.stringify({ por_email: texto(formData, "por_email") === "si", emails }) });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 400) return { error: mensajeDe400(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: ESPERAR };
    return { error: "No pudimos guardar los avisos ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/bot");
  return { hecho: "Avisos guardados." };
}

/** Un correo de prueba a quienes les llegan los avisos guardados. */
export async function probarAvisosBotAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    const { enviados } = await apiFetch<{ enviados: number }>("/panel/bot/avisos/prueba", { method: "POST" });
    return { hecho: enviados === 1 ? "Mandamos 1 correo de prueba. Si no lo ves, revisá el correo no deseado." : `Mandamos ${enviados} correos de prueba. Si no los ven, revisen el correo no deseado.` };
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 409) return { error: mensajeDe400(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: ESPERAR };
    return { error: "No pudimos mandar el correo. Probá de nuevo en unos minutos." };
  }
}
