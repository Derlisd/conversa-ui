"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { etiquetaDeClave } from "@/lib/credenciales";
import { texto, UUID } from "@/lib/formulario";
import { leerMisCanales } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";
import { errorDeRenovacion, guiaDeRenovacion, type GuiaMeta, type RespuestaRenovar } from "@/lib/error-de-renovacion";

/**
 * Renovar las credenciales de un canal de la propia empresa. Reglas del archivo:
 * - La renovación REEMPLAZA el objeto entero, así que se piden TODAS las claves que el proveedor necesita. Cuáles son
 *   lo dice la API (`credenciales_requeridas`), leído acá del canal y NO del formulario: ni el proveedor ni la lista de
 *   claves viajan desde el navegador. La API lo vuelve a exigir (400).
 * - Ningún valor de credencial vuelve al navegador, ni en un error. Los textos son propios, elegidos por el status.
 * - Nada se loguea ni se interpola un valor.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8). La empresa la pone la sesión, no la URL.
 *
 * **Por qué se relee el canal ANTES del PATCH y no sólo después de un 409** (las dos eran defendibles): hay que leerlo
 * igual, porque es la única fuente confiable de las claves que se piden. Esa misma lectura, hecha en el momento de
 * enviar, ya dice con datos frescos si el canal sigue siendo renovable y por qué no: cubre el modo que cambió con la
 * página abierta sin una segunda lectura, y el PATCH no se manda para recibir un 409 seguro. Lo que queda del 409 es la
 * ventana de milisegundos entre la lectura y el PATCH: ahí el texto es genérico a propósito ("cambió"), porque
 * adivinar cuál de los dos motivos fue sería decir algo que no sabemos.
 */
export type EstadoRenovar = { error?: string; recargar?: boolean; hecho?: boolean; avisos?: string[]; guia?: GuiaMeta };

export async function renovarCredencialesAction(persona: string, canalId: string, _previo: EstadoRenovar, formData: FormData): Promise<EstadoRenovar> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(canalId)) return { error: "Ese canal no existe." };

  const canal = (await leerMisCanales()).find((c) => c.id === canalId);
  if (!canal) return { error: "Ese canal ya no existe en tu empresa." };
  if (!canal.renovable) {
    return {
      error:
        canal.credencial_modo === "PLATAFORMA"
          ? "Las credenciales de este canal las administra Novasis Conecta: no hay nada que renovar desde acá."
          : "Las credenciales de este canal las renueva el equipo de Novasis Conecta: escribinos y las cambiamos.",
    };
  }

  const credenciales: Record<string, string> = {};
  const faltan: string[] = [];
  for (const clave of canal.credenciales_requeridas) {
    const valor = texto(formData, `cred_${clave}`).trim();
    if (valor) credenciales[clave] = valor;
    else if (!canal.credenciales_conservables.includes(clave)) faltan.push(etiquetaDeClave(clave));
  }
  if (faltan.length > 0) {
    return { error: `No se guardó nada. Faltan: ${faltan.join(", ")}.` };
  }

  let avisos: string[];
  try {
    const r = await apiFetch<RespuestaRenovar>(`/mi-empresa/canales/${canalId}/credenciales`, { method: "PATCH", body: JSON.stringify({ credenciales }) });
    avisos = r?.avisos ?? [];
  } catch (error) {
    const guia = guiaDeRenovacion(error, canal.proveedor);
    return { error: errorDeRenovacion(error, canal.proveedor) ?? mensajeDeError(error), ...(guia ? { guia } : {}) };
  }
  // Re-lee la pantalla: el estado del canal es del servidor, no de lo que acabamos de mandar.
  revalidatePath("/canales");
  return { hecho: true, avisos };
}

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 409) return "Este canal cambió mientras escribías y ya no se puede renovar desde acá. Actualizá la página: ahí se ve por qué.";
    if (error.status === 404) return "Ese canal ya no existe en tu empresa.";
    if (error.status === 400) return "No se guardó nada: revisá que no falte ninguna credencial.";
  }
  return "No pudimos guardar las credenciales ahora. Probá de nuevo en un momento.";
}
