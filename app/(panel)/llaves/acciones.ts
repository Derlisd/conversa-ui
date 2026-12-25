"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { borrarDelPanel } from "@/lib/accion-destructiva";
import { elegidos, texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { PERMISOS, TIPOS_DE_CANAL } from "./catalogo";

/**
 * Crear y revocar llaves de API de la propia empresa. Reglas del archivo:
 * - **El secreto en claro de una llave existe sólo en la respuesta del POST de creación**, y esta acción lo devuelve UNA vez
 *   (`creada.plaintext`) para que la pantalla lo muestre. No se guarda, no se loguea, no va a la URL, y la lista se relee
 *   (`revalidatePath`) sin él: la API no lo conserva. Nada de este archivo interpola el valor en un texto ni en un error.
 * - Los textos de error son propios, elegidos por el status: ni el cuerpo de la API ni lo escrito vuelven al navegador.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8). La empresa la pone la sesión, no la URL.
 */
export type EstadoLlave = { error?: string; recargar?: boolean; creada?: { nombre: string; plaintext: string } };

export async function crearLlaveAction(persona: string, _previo: EstadoLlave, formData: FormData): Promise<EstadoLlave> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;

  const nombre = texto(formData, "nombre").trim();
  if (!nombre) return { error: "Ponele un nombre a la llave: sirve para reconocerla después en la lista." };
  const scopes = elegidos(formData, "scopes", PERMISOS.map((p) => p.valor));
  if (scopes.length === 0) return { error: "Elegí al menos un permiso para la llave." };
  const tipos_canal = elegidos(formData, "tipos_canal", TIPOS_DE_CANAL.map((t) => t.valor));

  let respuesta: { plaintext?: unknown };
  try {
    respuesta = await apiFetch<{ plaintext?: unknown }>("/api-keys", { method: "POST", body: JSON.stringify({ nombre, scopes, tipos_canal }) });
  } catch (error) {
    return { error: mensajeDeError(error) };
  }
  // Una respuesta sin secreto no es una llave que se pueda usar: mejor decirlo que mostrar una pantalla vacía.
  if (typeof respuesta.plaintext !== "string" || !respuesta.plaintext) return { error: "No pudimos crear la llave ahora. Probá de nuevo en un momento." };
  revalidatePath("/llaves");
  return { creada: { nombre, plaintext: respuesta.plaintext } };
}

/** Revoca una llave de la empresa. Una llave que ya no está (404) no es un error: la lista se relee y deja de mostrarla activa. */
export async function revocarLlaveAction(persona: string, llaveId: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(llaveId)) return { error: "Esa llave no es válida." };
  return borrarDelPanel({
    ruta: `/api-keys/${llaveId}`,
    revalidar: "/llaves",
    hecho: "Revocaste la llave: ya no puede entrar.",
    yaNoEstaba: "Esa llave ya no estaba en la lista.",
    fallo: "No pudimos revocar la llave ahora. Probá de nuevo en un momento.",
  });
}

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 400) return "No se creó la llave: revisá el nombre y los permisos. Si elegiste enviar o leer mensajes, o ver los canales, marcá al menos un tipo de canal.";
    if (error.status === 429) return "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";
  }
  return "No pudimos crear la llave ahora. Probá de nuevo en un momento.";
}
