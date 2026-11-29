"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi } from "@/lib/api";
import { darDeBajaWebhook } from "@/lib/operador";
import { leerSesion } from "@/lib/sesion";
import { MOTIVO_MAX, MOTIVO_MIN, motivoValido } from "./motivo";

/**
 * La Server Action de la baja de un endpoint.
 *
 * - El motivo es OBLIGATORIO también acá (no sólo en la API): una baja sin motivo no sirve el día que alguien
 *   pregunta. Se valida antes de llamar y no se manda nada si no cumple.
 * - Los mensajes son propios, elegidos por el status: nada de lo que se muestra sale del cuerpo ni del `message` de la API.
 * - **Éxito = redirect** a la misma pantalla con la cuenta que la API devolvió en la URL (`?baja=N`): el endpoint
 *   queda como "dado de baja" y el aviso sobrevive al re-render.
 * - La sesión se juzga por la cookie (R8), antes de llamar a la API. El JWT nunca pasa por JavaScript del navegador.
 */

export type EstadoBaja = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Se usa con `.bind(null, tenantId, webhookId)` desde el formulario: los dos ids no viajan por campos editables. */
export async function darDeBajaAction(tenantId: string, webhookId: string, _previo: EstadoBaja, formData: FormData): Promise<EstadoBaja> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(tenantId) || !UUID.test(webhookId)) return { error: "Ese endpoint no existe." };

  const crudo = formData.get("motivo");
  const motivo = motivoValido(typeof crudo === "string" ? crudo : "");
  if (motivo === null) {
    return { error: `Escribí el motivo de la baja (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres): queda registrado con tu nombre y la fecha.` };
  }

  let canceladas: unknown;
  try {
    canceladas = (await darDeBajaWebhook(tenantId, webhookId, motivo)).entregas_canceladas;
  } catch (error) {
    return { error: mensajeDeBaja(error) };
  }
  const n = Number.isInteger(canceladas) && (canceladas as number) >= 0 ? (canceladas as number) : 0;
  // INERTE hoy (ver `empresas/acciones.ts`): las pantallas son dinámicas y `apiFetch` no cachea.
  revalidatePath(`/empresas/${tenantId}/webhooks`);
  redirect(`/empresas/${tenantId}/webhooks?baja=${n}`);
}

function mensajeDeBaja(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 400) return `La API rechazó el motivo: tiene que tener de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`;
    if (error.status === 404) return "Ese endpoint ya no existe en esta empresa. Recargá la pantalla.";
  }
  return "No pudimos dar de baja el endpoint ahora. Recargá la pantalla para ver cómo quedó y probá de nuevo.";
}
