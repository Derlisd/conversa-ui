"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { ERROR_REQUIERE_SEGUIMIENTO, armarCuerpoBot, campoDelError400, esRequiereSeguimiento, mensajeDe400, type EstadoBot } from "@/lib/bot-cuerpo";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion } from "../../../accion";

/**
 * Guardar el bot de UNA empresa desde la consola (`PUT /operador/empresas/:id/bot`). La empresa viaja atada con `bind`; la sesión se
 * juzga por la cookie antes de llamar a la API. Las reglas del formulario son las del panel (`lib/bot-cuerpo.ts`); el 400 trae el mensaje de la API.
 */
export async function guardarBotDeEmpresa(tenantId: string, _previo: EstadoBot, formData: FormData): Promise<EstadoBot> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  const armado = armarCuerpoBot(formData);
  if ("error" in armado) return { error: armado.error, campo: armado.campo };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/bot`, { method: "PUT", body: JSON.stringify(armado.cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) {
      const error400 = mensajeDe400(error.cuerpo);
      return { error: error400, campo: campoDelError400(error400, "habilidades" in armado.cuerpo, error.cuerpo) };
    }
    if (error instanceof ErrorApi && error.status === 409 && esRequiereSeguimiento(error.cuerpo)) return { error: ERROR_REQUIERE_SEGUIMIENTO, campo: "habilidades", enlace: `/empresas/${tenantId}/seguimientos` };
    return { error: mensajeDeApi(error, "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.", { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath(`/empresas/${tenantId}/bot`);
  return { guardado: true };
}
