"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { esDia, finDelDia } from "@/lib/ruteo-fechas";
import { textoRequisito } from "@/lib/ruteo-tipos";
import { errorDeEquipo } from "../equipo/errores";
import { llamar, numeroOpcional } from "./llamar";

/** Configuración, activación y desactivación del ruteo (ADMIN). */

const POLITICAS = ["ESPERAR", "RESPALDO"];
const ACCIONES_SLA = ["AVISAR", "AVISAR_Y_REASIGNAR", "REASIGNAR"];

const marcada = (f: FormData, nombre: string) => f.get(nombre) === "on";

export async function guardarConfigAction(persona: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const memoria = numeroOpcional(formData.get("memoria_dias"));
  const sla = numeroOpcional(formData.get("sla_minutos"));
  const tope = numeroOpcional(formData.get("tope_abiertas_por_persona"));
  if (memoria === null || Number.isNaN(memoria) || memoria < 1 || memoria > 365) return { error: "La memoria del cliente va de 1 a 365 días." };
  if (sla !== null && (Number.isNaN(sla) || sla < 2 || sla > 240)) return { error: "El plazo de primera respuesta va de 2 a 240 minutos, o vacío si no lo usás." };
  if (tope !== null && (Number.isNaN(tope) || tope < 1 || tope > 200)) return { error: "El tope de conversaciones abiertas va de 1 a 200, o vacío si no hay tope." };
  const politica = texto(formData, "politica_ausencia");
  const accionSla = texto(formData, "sla_accion");
  if (!POLITICAS.includes(politica)) return { error: "Elegí qué pasa cuando el vendedor no está." };
  if (!ACCIONES_SLA.includes(accionSla)) return { error: "Elegí qué pasa cuando se vence el plazo." };
  const defecto = texto(formData, "equipo_defecto_id");
  if (defecto && !UUID.test(defecto)) return { error: "Ese equipo no es válido." };
  const hasta = texto(formData, "transicion_hasta");
  if (hasta && !esDia(hasta)) return { error: "La fecha de fin de la transición no es válida." };
  const cuerpo = {
    duenio_erp: marcada(formData, "duenio_erp"),
    por_equipo: marcada(formData, "por_equipo"),
    por_nombre: marcada(formData, "por_nombre"),
    nombrar_al_agente: marcada(formData, "nombrar_al_agente"),
    memoria_dias: memoria,
    politica_ausencia: politica,
    equipo_defecto_id: defecto || null,
    sla_minutos: sla,
    sla_accion: accionSla,
    tope_abiertas_por_persona: tope,
    exigir_en_linea: marcada(formData, "exigir_en_linea"),
    transicion_hasta: hasta ? finDelDia(hasta) : null,
  };
  const r = await llamar("PUT", "config", cuerpo, "No pudimos guardar la configuración ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo");
  return { hecho: "Guardamos la configuración." };
}

/** Prende el ruteo. Si falta algo, la API responde 400 con la lista `faltan`: se dice cada requisito en texto. */
export async function activarAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    await apiFetch("/mi-empresa/ruteo/activar", { method: "POST" });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) {
      const faltan = (error.cuerpo as { faltan?: unknown } | null)?.faltan;
      if (Array.isArray(faltan) && faltan.length) {
        return { error: `Todavía no se puede activar. ${faltan.map((f) => textoRequisito(String(f))).join(" ")}` };
      }
    }
    if (error instanceof ErrorApi && error.status === 502) return { error: "Chatwoot no respondió. Probá de nuevo en un momento." };
    return errorDeEquipo(error, "No pudimos activar el ruteo ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/ruteo");
  return { hecho: "Activamos el ruteo." };
}

export async function desactivarAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const r = await llamar("POST", "desactivar", undefined, "No pudimos desactivar el ruteo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo");
  return { hecho: "Desactivamos el ruteo. Las conversaciones vuelven a llegar como antes." };
}

/** `error`: la sesión ya es de otra empresa, y sus personas no son las de esta pantalla. */
export type PersonasEncontradas = { personas: { usuario_id: string; email: string }[]; error?: string; recargar?: boolean };

/** Busca personas por email en el servidor para los selectores cuando la empresa tiene más de las que caben en la lista. Sólo ADMIN. */
export async function buscarPersonasAction(persona: string, q: string): Promise<PersonasEncontradas> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return { personas: [], ...rechazo };
  const consulta = q.trim().slice(0, 100);
  try {
    const r = await apiFetch<{ items: { usuario_id: string; email: string }[] }>(`/mi-empresa/personas?pagina=1&tamanio=20&q=${encodeURIComponent(consulta)}`);
    return { personas: r.items.map((p) => ({ usuario_id: p.usuario_id, email: p.email })) };
  } catch {
    return { personas: [] };
  }
}
