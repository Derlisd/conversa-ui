"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { mensajeDe400 } from "@/lib/bot-cuerpo";
import { MENSAJE_GENERICO, armarCuerpoIntegracionCrm, type EstadoIntegracionCrm } from "@/lib/integracion-crm";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion } from "../../../accion";

/** Guardar la integración con el CRM de UNA empresa (`PUT /operador/empresas/:id/integracion-crm`). La empresa viaja atada con `bind`. */
export async function guardarIntegracionCrmDeEmpresa(tenantId: string, _previo: EstadoIntegracionCrm, formData: FormData): Promise<EstadoIntegracionCrm> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  const armado = armarCuerpoIntegracionCrm(formData);
  if ("error" in armado) return { error: armado.error };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/integracion-crm`, { method: "PUT", body: JSON.stringify(armado.cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) return { error: mensajeDe400(error.cuerpo) };
    return { error: mensajeDeApi(error, MENSAJE_GENERICO, { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath(`/empresas/${tenantId}/integracion-crm`);
  return { guardado: true };
}
