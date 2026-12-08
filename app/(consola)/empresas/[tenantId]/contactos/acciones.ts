"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- la acción lleva la firma fija (previo, datos) de `useActionState` */

import { ErrorApi, apiFetch } from "@/lib/api";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion, type EstadoAccion } from "../../../accion";

/** Suprimir los resúmenes y transcripciones de un contacto (`POST /operador/empresas/:id/contactos/:id/suprimir`). Ambos ids viajan atados. */
export async function suprimirContacto(tenantId: string, contactoId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(contactoId)) return { error: "Ese contacto no existe." };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/contactos/${contactoId}/suprimir`, { method: "POST" });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese contacto no existe en esta empresa." };
    return { error: mensajeDeApi(error, "No pudimos suprimir los datos ahora. Probá de nuevo en un momento.") };
  }
  return { ok: true, aviso: "Los datos del contacto se suprimieron." };
}
