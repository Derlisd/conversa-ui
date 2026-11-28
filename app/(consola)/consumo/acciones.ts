"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { leerTecho } from "./techo";

/**
 * Cambiar el techo mensual de una empresa. El techo se GUARDA y se muestra; nada lo hace cumplir todavía.
 *
 * - La sesión se juzga por la cookie (R8) antes de llamar a la API; el valor se valida antes de mandarlo.
 * - Los mensajes son propios, elegidos por el status: nada de lo que se muestra sale del cuerpo de la API.
 * - Éxito = redirect a la misma pantalla con `?r=techo`: lo que queda en la URL sobrevive al refresco.
 *   `revalidatePath('/hoy')` porque la alerta de la pantalla principal depende de este número.
 */
export type EstadoTecho = { error?: string; /** Lo que la persona escribió, para que React 19 (que resetea el formulario al terminar la acción) no se lo borre tras un error. */ valor?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(formData: FormData, nombre: string): string {
  const valor = formData.get(nombre);
  return typeof valor === "string" ? valor : "";
}

export async function cambiarTecho(_previo: EstadoTecho, formData: FormData): Promise<EstadoTecho> {
  if (!(await leerSesion())) redirect("/entrar");
  const tenantId = texto(formData, "tenant_id");
  if (!UUID.test(tenantId)) return { error: "Esa empresa no existe." };
  const escrito = texto(formData, "techo");
  const leido = leerTecho(escrito);
  if (!leido.ok) return { error: leido.error, valor: escrito };

  try {
    await apiFetch(`/operador/empresas/${tenantId}/techo`, { method: "PATCH", body: JSON.stringify({ techo_mensual: leido.valor }) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Esa empresa ya no existe.", valor: escrito };
    if (error instanceof ErrorApi && error.status === 400) return { error: "La API rechazó ese techo.", valor: escrito };
    return { error: "No pudimos guardar el techo ahora. Probá de nuevo en un momento.", valor: escrito };
  }
  const periodo = texto(formData, "periodo") === "anterior" ? "anterior" : "actual";
  revalidatePath("/hoy");
  revalidatePath("/consumo");
  return redirect(`/consumo?empresa=${tenantId}${periodo === "anterior" ? "&periodo=anterior" : ""}&r=techo`);
}
