"use server";

import { revalidatePath } from "next/cache";
import { exigirPersona } from "@/lib/persona-del-panel";
import { esDia, finDelDia, inicioDelDia } from "@/lib/ruteo-fechas";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { llamar } from "../llamar";

/** Ausencias (ADMIN: de todos; AGENTE: las suyas, y la API lo hace cumplir). Las fechas son días corridos de Paraguay (UTC-3). */


function leerCampos(formData: FormData): { error: string } | { desde: string; hasta: string; motivo: string; respaldo: string; persona: string } {
  const desde = texto(formData, "desde");
  const hasta = texto(formData, "hasta");
  const motivo = texto(formData, "motivo").trim();
  const respaldo = texto(formData, "respaldo_usuario_id");
  const persona = texto(formData, "usuario_id");
  if (!esDia(desde) || !esDia(hasta)) return { error: "Elegí desde y hasta qué día." };
  if (hasta < desde) return { error: "El último día no puede ser anterior al primero." };
  if (motivo.length > 200) return { error: "El motivo llega hasta 200 caracteres." };
  if (respaldo && !UUID.test(respaldo)) return { error: "Ese respaldo no es válido." };
  if (persona && !UUID.test(persona)) return { error: "Esa persona no es válida." };
  return { desde, hasta, motivo, respaldo, persona };
}

export async function crearAusenciaAction(persona: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const c = leerCampos(formData);
  if ("error" in c) return { error: c.error };
  const cuerpo = { ...(c.persona ? { usuario_id: c.persona } : {}), desde: inicioDelDia(c.desde), hasta: finDelDia(c.hasta), ...(c.motivo ? { motivo: c.motivo } : {}), respaldo_usuario_id: c.respaldo || null };
  const r = await llamar("POST", "ausencias", cuerpo, "No pudimos cargar la ausencia ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/ausencias");
  return { hecho: "Cargamos la ausencia." };
}

export async function editarAusenciaAction(persona: string, id: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: "Esa ausencia no es válida." };
  const c = leerCampos(formData);
  if ("error" in c) return { error: c.error };
  const r = await llamar("PATCH", `ausencias/${id}`, { desde: inicioDelDia(c.desde), hasta: finDelDia(c.hasta), motivo: c.motivo, respaldo_usuario_id: c.respaldo || null }, "No pudimos guardar la ausencia ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/ausencias");
  return { hecho: "Guardamos la ausencia." };
}

export async function eliminarAusenciaAction(persona: string, id: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: "Esa ausencia no es válida." };
  const r = await llamar("DELETE", `ausencias/${id}`, undefined, "No pudimos borrar la ausencia ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/ausencias");
  return { hecho: "Borramos la ausencia." };
}
