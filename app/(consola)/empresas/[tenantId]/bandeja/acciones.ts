"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi } from "@/lib/api";
import type { EstadoAccion } from "@/lib/formulario";
import { cambiarModoBandeja, generarEnlaceDeBandeja, type ModoBandeja } from "@/lib/operador";
import { leerSesion } from "@/lib/sesion";

/**
 * Las Server Actions de la bandeja de una empresa: el enlace de ingreso a Chatwoot y dónde atiende.
 *
 * - El enlace es un SECRETO: vuelve sólo en el estado de la acción (el componente lo muestra una vez), nunca en la URL,
 *   en una cookie ni en un log; esta acción no escribe nada en consola.
 * - Los mensajes son propios, elegidos por el status: nada de lo que se muestra sale del cuerpo ni del `message` de la API.
 * - Un fallo de Chatwoot (502 o cualquier otro) no rompe la pantalla: se dice en el mismo lugar y el resto de la consola sigue.
 */

export type EstadoEnlace = { url?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Se usa con `.bind(null, tenantId, usuarioId)`: los ids no viajan por campos editables. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- firma de `useActionState`: el estado previo no se usa.
export async function generarEnlaceAction(tenantId: string, usuarioId: string, _previo: EstadoEnlace): Promise<EstadoEnlace> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(tenantId) || !UUID.test(usuarioId)) return { error: "Esa persona no existe." };

  try {
    const { url } = await generarEnlaceDeBandeja(tenantId, usuarioId);
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return { error: mensajeDeEnlace(null) };
    return { url };
  } catch (error) {
    return { error: mensajeDeEnlace(error) };
  }
}

/** Pasa la empresa a la bandeja propia o la vuelve a Chatwoot. */
export async function cambiarModoDeEmpresaAction(tenantId: string, modo: ModoBandeja["modo"]): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(tenantId)) return { error: "Esa empresa no existe." };
  if (modo !== "CHATWOOT" && modo !== "CONECTA") return { error: "Ese modo no existe." };
  try {
    await cambiarModoBandeja(tenantId, modo);
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Esa empresa ya no existe. Volvé a la lista de empresas." };
    return { error: "No pudimos cambiar dónde atiende. Probá de nuevo en un momento." };
  }
  revalidatePath(`/empresas/${tenantId}/bandeja`);
  return { hecho: modo === "CONECTA" ? "Listo: la empresa ya atiende en la bandeja de Conecta." : "Listo: la empresa vuelve a atender en Chatwoot." };
}

function mensajeDeEnlace(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 404) return "Esa persona ya no es administradora de esta empresa. Recargá la pantalla.";
    if (error.status === 409) return "Todavía no se puede generar el enlace: la bandeja no está habilitada, su cuenta no se creó o esa persona aún no tiene acceso. Recargá la pantalla.";
  }
  return "No pudimos generar el enlace: la bandeja (Chatwoot) no respondió. El resto de la consola sigue funcionando; probá de nuevo en un momento.";
}
