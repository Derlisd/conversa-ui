"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { borrarDelPanel } from "@/lib/accion-destructiva";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";

/**
 * Agregar y quitar hosts de la lista de destinos permitidos de la propia empresa. La API normaliza (minúsculas, sin espacios)
 * y valida el formato; acá sólo se decide el texto del error por el status. Un host repetido no es un error (la API devuelve el
 * existente). La empresa la pone la sesión (R8), no la URL.
 */
export type EstadoHost = { error?: string; recargar?: boolean; agregado?: string };

export async function agregarHostAction(persona: string, _previo: EstadoHost, formData: FormData): Promise<EstadoHost> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const host = texto(formData, "host").trim();
  if (!host) return { error: "Escribí el host que querés permitir, por ejemplo cdn.ejemplo.com." };

  let guardado: { host?: unknown };
  try {
    guardado = await apiFetch<{ host?: unknown }>("/hosts-permitidos", { method: "POST", body: JSON.stringify({ host }) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) {
      return { error: "Ese host no es válido: escribí sólo el nombre, sin https://, sin puerto, sin ruta y sin comodín (por ejemplo cdn.ejemplo.com)." };
    }
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: "No pudimos agregar el host ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/hosts");
  return { agregado: typeof guardado.host === "string" ? guardado.host : host.toLowerCase() };
}

/**
 * Quita un host. Uno que ya no está (404) no es un error: la lista se relee y se dice.
 *
 * `confirmoApertura` lo liga la página en `true` SÓLO sobre el último host, que es donde mostró la advertencia de que la
 * lista vacía deja mandar a cualquier destino (deuda 31). Si la página estaba vieja —se dibujó con 2 y otra pestaña ya quitó
 * uno— llega en `false` sobre el que en realidad es el último, la API responde 409 sin tocar nada, y acá se dice la
 * consecuencia y se relee la lista: al redibujarse, la ficha ya muestra la advertencia y la persona decide con la verdad.
 *
 * **`=== true`, no un truthy, a propósito.** `ConfirmarAccion` llama a la acción con `(estadoPrevio, formData)` DESPUÉS de
 * los argumentos ligados: si alguien la ligara sólo con la persona y el id, este parámetro recibiría el estado previo (`{}`), que es
 * truthy, y la confirmación se daría sola. Con el chequeo estricto ese error falla cerrado (pide confirmar), no abierto.
 */
export async function quitarHostAction(persona: string, hostId: string, confirmoApertura: boolean): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(hostId)) return { error: "Ese host no es válido." };
  return borrarDelPanel({
    ruta: `/hosts-permitidos/${hostId}${confirmoApertura === true ? "?confirmo_apertura=true" : ""}`,
    revalidar: "/hosts",
    hecho: "Quitaste el host de la lista.",
    yaNoEstaba: "Ese host ya no estaba en la lista.",
    fallo: "No pudimos quitar el host ahora. Probá de nuevo en un momento.",
    conflicto:
      "No lo quitamos: es el último host de tu lista (alguien quitó otro mientras tenías la página abierta). Si lo quitás, Novasis Conecta podrá mandar a CUALQUIER destino público. Ya actualizamos la lista: si querés hacerlo igual, confirmalo de nuevo.",
  });
}
