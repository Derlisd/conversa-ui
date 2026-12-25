"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { mensajeDe400 } from "@/lib/bot-cuerpo";
import { MENSAJE_GENERICO, armarCuerpoIntegracionCrm, type EstadoIntegracionCrm } from "@/lib/integracion-crm";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

/** Guardar la integración con el CRM de MI empresa (`PUT /panel/integracion-crm`, sólo ADMIN: el AGENTE recibe 403). La empresa la pone la sesión. */
export async function guardarIntegracionCrmAction(persona: string, _previo: EstadoIntegracionCrm, formData: FormData): Promise<EstadoIntegracionCrm> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const armado = armarCuerpoIntegracionCrm(formData);
  if ("error" in armado) return { error: armado.error };
  try {
    await apiFetch("/panel/integracion-crm", { method: "PUT", body: JSON.stringify(armado.cuerpo) });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 400) return { error: mensajeDe400(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: MENSAJE_GENERICO };
  }
  revalidatePath("/integracion-crm");
  return { guardado: true };
}
