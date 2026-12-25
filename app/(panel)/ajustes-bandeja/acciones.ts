"use server";

import { revalidatePath } from "next/cache";
import { llamarBandeja, type ConfigBandeja } from "@/lib/bandeja/ajustes";
import type { EstadoAccion } from "@/lib/formulario";

const VISIBILIDADES = ["PROPIAS", "EQUIPO", "TODAS"];
const BOOLEANOS = ["agente_puede_tomar", "agente_puede_reasignar", "agente_puede_devolver", "resultado_obligatorio", "ia_activa"] as const;

async function guardar(cuerpo: Partial<ConfigBandeja>, hecho: string, fallo: string): Promise<EstadoAccion> {
  const r = await llamarBandeja("PATCH", "ajustes", cuerpo, fallo);
  if (!r.ok) return { error: r.error };
  revalidatePath("/ajustes-bandeja");
  return { hecho };
}

/** Permisos e IA. El modo tiene su propia acción, con confirmación: acá no pasa aunque venga. */
export async function guardarAjustesAction(cambios: Partial<ConfigBandeja>): Promise<EstadoAccion> {
  const cuerpo: Partial<ConfigBandeja> = {};
  if (cambios.visibilidad_agente !== undefined && VISIBILIDADES.includes(cambios.visibilidad_agente)) cuerpo.visibilidad_agente = cambios.visibilidad_agente;
  for (const campo of BOOLEANOS) if (typeof cambios[campo] === "boolean") cuerpo[campo] = cambios[campo];
  if (!Object.keys(cuerpo).length) return { error: "No hay nada para guardar." };
  return guardar(cuerpo, "Guardamos los cambios.", "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.");
}

export async function cambiarModoAction(modo: ConfigBandeja["modo"]): Promise<EstadoAccion> {
  if (modo !== "CHATWOOT" && modo !== "CONECTA") return { error: "Ese modo no existe." };
  const hecho = modo === "CONECTA" ? "Listo: ahora las conversaciones se atienden en Novasis Conecta." : "Listo: las conversaciones se vuelven a atender en Chatwoot.";
  return guardar({ modo }, hecho, "No pudimos cambiar dónde se atiende. Probá de nuevo en un momento.");
}
