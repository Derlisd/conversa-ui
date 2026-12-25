"use server";

import { revalidatePath } from "next/cache";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { llamar } from "../../ruteo/llamar";
import { armarHorario } from "./horario";

/**
 * Cómo atiende una persona: horario, nombre que ve el cliente y, sólo el ADMIN, si el cliente puede ver su nombre. El AGENTE no manda
 * `visible_para_clientes` (la API lo rechaza con 403 si lo cambia): el formulario no se lo ofrece y acá tampoco viaja.
 */
export async function guardarAtencionAction(persona: string, usuarioId: string, esAdmin: boolean, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  const alias = texto(formData, "alias_publico").trim();
  if (alias.length > 40) return { error: "El nombre que ve el cliente llega hasta 40 caracteres." };
  const armado = armarHorario(formData);
  if ("error" in armado) return { error: armado.error };
  const cuerpo = { horario: armado.horario, alias_publico: alias || null, ...(esAdmin ? { visible_para_clientes: formData.get("visible_para_clientes") !== null } : {}) };
  const r = await llamar("PUT", `personas/${usuarioId}/atencion`, cuerpo, "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/mi-empresa/atencion");
  return { hecho: "Guardamos los cambios." };
}
