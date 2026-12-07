"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { texto } from "@/lib/formulario";
import { DIAS_DEL_BOT, irASinAccesoSi403, type HorarioDelBot } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";

/**
 * Guardar la configuración del bot de la propia empresa (`PUT /panel/bot`). Reglas del archivo:
 * - La sesión se juzga por la cookie antes de llamar a la API; la empresa la pone la sesión.
 * - Un día marcado «Cerrado» (o sin horas) no viaja en el horario: la API entiende "ausente" como cerrado.
 * - El 422 de la API (activar sin ERP) trae un `message` pensado para la persona: es el único cuerpo que se muestra.
 */
export type EstadoBot = { error?: string; guardado?: boolean };

export const MAX_INSTRUCCIONES = 2000;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function guardarBotAction(_previo: EstadoBot, formData: FormData): Promise<EstadoBot> {
  if (!(await leerSesion())) redirect("/entrar");

  const instrucciones = texto(formData, "instrucciones");
  if (instrucciones.length > MAX_INSTRUCCIONES) return { error: `Las instrucciones pueden tener hasta ${MAX_INSTRUCCIONES} caracteres.` };

  const horario: HorarioDelBot = {};
  for (const dia of DIAS_DEL_BOT) {
    if (formData.get(`${dia}_cerrado`) !== null) continue;
    const desde = texto(formData, `${dia}_desde`);
    const hasta = texto(formData, `${dia}_hasta`);
    if (!desde && !hasta) continue;
    if (!HORA.test(desde) || !HORA.test(hasta)) return { error: "Completá las horas de cada día abierto, o marcalo como cerrado." };
    if (desde >= hasta) return { error: "En cada día, la hora de apertura tiene que ser anterior a la de cierre." };
    horario[dia] = [{ desde, hasta }];
  }

  try {
    await apiFetch("/panel/bot", {
      method: "PUT",
      body: JSON.stringify({ activo: formData.get("activo") !== null, instrucciones, horario }),
    });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 422) return { error: mensajeDe422(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: "No pudimos guardar los cambios ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/bot");
  return { guardado: true };
}

function mensajeDe422(cuerpo: unknown): string {
  const m = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { message?: unknown }).message : undefined;
  const texto = Array.isArray(m) ? m.filter((x) => typeof x === "string").join(" ") : m;
  return typeof texto === "string" && texto ? texto : "No se pudo guardar: revisá los datos.";
}
