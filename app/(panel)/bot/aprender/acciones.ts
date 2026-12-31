"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { type AceptarAprendizaje, faltaParaAgregar } from "@/lib/aprender";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

export type EstadoAprenderAccion = { error?: string; hecho?: string; recargar?: boolean };

/** Viaja en la URL de la API. */
const ID = /^[0-9a-f-]{36}$/i;
const INVALIDO: EstadoAprenderAccion = { error: "Ese tema no es válido. Recargá la página." };

async function escribir(persona: string, ruta: string, cuerpo: unknown, hecho: string): Promise<EstadoAprenderAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    await apiFetch(`/panel/bot/aprender/${ruta}`, { method: "POST", ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) });
  } catch (e) {
    irASinAccesoSi403(e);
    if (e instanceof ErrorApi && e.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    if (e instanceof ErrorApi && e.status === 404) return { error: "Este tema ya no está. Recargá la página para ver la lista al día.", recargar: true };
    return { error: mensajeDeApi(e, "No pudimos guardar ahora. Probá de nuevo en un momento.") };
  }
  // Lo agregado se ve también en la pantalla del bot.
  revalidatePath("/bot", "layout");
  return { hecho };
}

export async function analizarAction(persona: string): Promise<EstadoAprenderAccion> {
  return escribir(persona, "analizar", undefined, "");
}

export async function agregarAlBotAction(persona: string, id: string, datos: AceptarAprendizaje): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  const falta = faltaParaAgregar(datos);
  if (falta) return { error: falta };
  return escribir(persona, `${id}/aceptar`, datos, "Listo: el bot ya lo usa.");
}

export async function descartarTemaAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/descartar`, undefined, "Descartado: no vuelve a aparecer aunque lo pregunten de nuevo.");
}

export async function recuperarTemaAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/recuperar`, undefined, "Volvió a la lista.");
}
