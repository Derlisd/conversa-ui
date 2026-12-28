"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { esMotivo, type Alcance, type DetallePedido } from "@/lib/borrado";
import { UUID, type EstadoAccion } from "@/lib/formulario";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

/** Acciones de los pedidos de borrado (solo ADMIN: la API lo juzga). La empresa sale de la sesión; los textos de error son propios. */

const RUTA = "/borrados";
const FALLO = "No pudimos hacerlo ahora. Probá de nuevo en un momento.";
const NO_VALE = "Ese pedido no es válido.";

/** El pedido cambió por otro lado: se relee la lista y se dice. Lo demás es un error. */
function alFallar(error: unknown): EstadoAccion {
  irASinAccesoSi403(error);
  if (error instanceof ErrorApi && (error.status === 404 || error.status === 409)) {
    revalidatePath(RUTA);
    return { hecho: error.status === 404 ? "Ese pedido ya no está en la lista." : "Otra persona ya lo resolvió o lo está confirmando ahora. Actualizamos la lista." };
  }
  if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
  return { error: FALLO };
}

export async function confirmarBorradoAction(persona: string, id: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: NO_VALE };
  try {
    await apiFetch(`/mi-empresa/borrados/${id}/confirmar`, { method: "POST", body: JSON.stringify({ confirmacion: "BORRAR" }) });
  } catch (error) {
    return alFallar(error);
  }
  revalidatePath(RUTA);
  return { hecho: "Confirmado. Sus datos se están borrando: en la lista ves si falta algo." };
}

export async function rechazarBorradoAction(persona: string, id: string, motivo: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id) || !esMotivo(motivo)) return { error: NO_VALE };
  let avisado: boolean | undefined;
  try {
    ({ aviso_enviado: avisado } = await apiFetch<{ aviso_enviado?: boolean }>(`/mi-empresa/borrados/${id}/rechazar`, { method: "POST", body: JSON.stringify({ motivo }) }));
  } catch (error) {
    return alFallar(error);
  }
  revalidatePath(RUTA);
  return { hecho: avisado === false ? "Rechazamos el pedido, pero no pudimos avisarle a la persona. Respondele vos con el código del pedido." : "Rechazamos el pedido y le avisamos a la persona." };
}

/** Cuánto se borraría: se pide al abrir la confirmación. Si no se puede saber, se confirma igual sin los números. */
export async function verAlcanceAction(persona: string, id: string): Promise<{ alcance?: Alcance | null; error?: string; recargar?: boolean }> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: NO_VALE };
  try {
    const { alcance } = await apiFetch<DetallePedido>(`/mi-empresa/borrados/${id}`);
    return { alcance };
  } catch (error) {
    irASinAccesoSi403(error);
    return { error: FALLO };
  }
}
