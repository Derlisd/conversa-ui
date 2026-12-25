"use server";

import { revalidatePath } from "next/cache";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { llamar } from "../llamar";

/** Equipos de atención (ADMIN). Cada cambio se lleva a Chatwoot sin bloquear; si falla, la barrida horaria lo repara. */

const CLAVE = /^[a-z][a-z0-9_]{1,23}$/;

function miembrosDe(formData: FormData): string[] {
  return [...new Set(formData.getAll("miembros").filter((v): v is string => typeof v === "string" && UUID.test(v)))];
}

function leerCampos(formData: FormData): { error: string } | { nombre: string; descripcion: string; ignora: boolean; activo: boolean; miembros: string[] } {
  const nombre = texto(formData, "nombre").trim();
  const descripcion = texto(formData, "descripcion_bot").trim();
  if (!nombre || nombre.length > 60) return { error: "El nombre del equipo es obligatorio y llega hasta 60 caracteres." };
  if (descripcion.length > 300) return { error: "La descripción para el bot llega hasta 300 caracteres." };
  return { nombre, descripcion, ignora: formData.get("ignora_duenio") === "on", activo: formData.get("activo") === "on", miembros: miembrosDe(formData) };
}

export async function crearEquipoAction(persona: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const clave = texto(formData, "clave").trim();
  if (!CLAVE.test(clave)) return { error: "La clave son 2 a 24 caracteres: minúsculas, números o guión bajo, y empieza con una letra (por ejemplo, cobranzas)." };
  const c = leerCampos(formData);
  if ("error" in c) return { error: c.error };
  const r = await llamar("POST", "equipos", { clave, nombre: c.nombre, descripcion_bot: c.descripcion || undefined, ignora_duenio: c.ignora, activo: c.activo, miembros: c.miembros }, "No pudimos crear el equipo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/equipos");
  return { hecho: `Creamos el equipo ${c.nombre}.` };
}

export async function editarEquipoAction(persona: string, id: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: "Ese equipo no es válido." };
  const c = leerCampos(formData);
  if ("error" in c) return { error: c.error };
  const r = await llamar("PATCH", `equipos/${id}`, { nombre: c.nombre, descripcion_bot: c.descripcion, ignora_duenio: c.ignora, activo: c.activo, miembros: c.miembros }, "No pudimos guardar el equipo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/equipos");
  return { hecho: "Guardamos el equipo." };
}

export async function eliminarEquipoAction(persona: string, id: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: "Ese equipo no es válido." };
  const r = await llamar<{ eliminado?: boolean }>("DELETE", `equipos/${id}`, undefined, "No pudimos eliminar el equipo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/equipos");
  return { hecho: r.datos?.eliminado === false ? "El equipo quedó inactivo y se borra de Chatwoot en la próxima limpieza." : "Eliminamos el equipo." };
}

export async function crearDesdePlantillaAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const r = await llamar<{ rubro: string; creados: string[]; existentes: string[] }>("POST", "equipos/desde-plantilla", undefined, "No pudimos crear los equipos ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/equipos");
  const { creados, existentes } = r.datos;
  if (creados.length === 0) return { hecho: "Ya tenés todos los equipos de la plantilla de tu rubro." };
  return { hecho: `Creamos ${creados.length} ${creados.length === 1 ? "equipo" : "equipos"}: ${creados.join(", ")}.${existentes.length ? ` Ya tenías: ${existentes.join(", ")}.` : ""}` };
}
