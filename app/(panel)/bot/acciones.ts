"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { ERROR_REQUIERE_SEGUIMIENTO, armarCuerpoBot, campoDelError400, esRequiereSeguimiento, mensajeDe400, type EstadoBot } from "@/lib/bot-cuerpo";
import type { CompraDePrueba, MensajeDePrueba, ResultadoDePrueba, RespuestaDePrueba } from "@/componentes/probar-bot";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

/**
 * Guardar la configuración del bot de la propia empresa (`PUT /panel/bot`). La sesión se juzga por la cookie antes de llamar a la API;
 * la empresa la pone la sesión. Las reglas del formulario viven en `lib/bot-cuerpo.ts` (las comparte la consola del operador).
 */
export async function guardarBotAction(persona: string, _previo: EstadoBot, formData: FormData): Promise<EstadoBot> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const armado = armarCuerpoBot(formData);
  if ("error" in armado) return { error: armado.error, campo: armado.campo };

  try {
    await apiFetch("/panel/bot", { method: "PUT", body: JSON.stringify(armado.cuerpo) });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 400) {
      const error400 = mensajeDe400(error.cuerpo);
      return { error: error400, campo: campoDelError400(error400, "habilidades" in armado.cuerpo, error.cuerpo) };
    }
    if (error instanceof ErrorApi && error.status === 409 && esRequiereSeguimiento(error.cuerpo)) return { error: ERROR_REQUIERE_SEGUIMIENTO, campo: "habilidades", enlace: "/seguimientos" };
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: "No pudimos guardar los cambios ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/bot");
  return { guardado: true };
}

/** Probar el bot con lo que está en pantalla (`POST /panel/bot/probar`): no guarda nada ni le escribe a nadie. */
export async function probarBotAction(persona: string, formData: FormData, mensajes: MensajeDePrueba[], compra?: CompraDePrueba): Promise<ResultadoDePrueba> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const armado = armarCuerpoBot(formData);
  if ("error" in armado) return { error: armado.error };
  try {
    return { respuesta: await apiFetch<RespuestaDePrueba>("/panel/bot/probar", { method: "POST", body: JSON.stringify({ config: armado.cuerpo, mensajes, compra }) }) };
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && (error.status === 400 || error.status === 409)) return { error: mensajeDe400(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: "Muchos mensajes seguidos. Esperá un minuto y seguí probando." };
    return { error: "No pudimos probar el bot ahora. Probá de nuevo en un momento." };
  }
}
