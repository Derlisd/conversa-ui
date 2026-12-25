"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { elegidos, texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { irASinAccesoSi403 } from "@/lib/panel";
import { DIAS_DEL_BOT } from "@/lib/bot-constantes";
import { exigirPersona } from "@/lib/persona-del-panel";
import { MENSAJE_HORAS, leerHoras, type ConfigSeguimiento } from "@/lib/seguimiento";

/**
 * Acciones de los recordatorios (solo ADMIN: la API lo juzga). Reglas del archivo:
 * - La empresa sale de la sesión; los ids se validan como UUID antes de tocar la API.
 * - Los textos de error son propios, elegidos por el status. De la API solo se muestran los mensajes de los 400/409, que ella
 *   escribe en castellano para quien administra el negocio (y acotados).
 */

const FALLO = "No pudimos hacerlo ahora. Probá de nuevo en un momento.";
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export type EstadoConfig = EstadoAccion;

function mensajeDelCuerpo(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null || !("message" in cuerpo)) return null;
  const m = (cuerpo as { message: unknown }).message;
  const t = Array.isArray(m) ? m.find((x): x is string => typeof x === "string") : m;
  return typeof t === "string" && t.trim() ? t.trim().slice(0, 240) : null;
}

/** Lo que se dice cuando la API rechaza: 403 → sin acceso; 429, 400 y 409 con su texto; lo demás, el genérico. */
function errorDe(error: unknown, fallo = FALLO): { error: string } {
  irASinAccesoSi403(error);
  if (error instanceof ErrorApi) {
    if (error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    const m = mensajeDelCuerpo(error.cuerpo);
    if ((error.status === 400 || error.status === 409) && m) return { error: m };
  }
  return { error: fallo };
}

type Horario = NonNullable<ConfigSeguimiento["horario"]>;

/** Lee el horario propio del formulario: por día, tramos «desde/hasta»; un día cerrado (o sin horas) no viaja. */
function leerHorario(formData: FormData): { horario: Horario } | { error: string } {
  const horario: Horario = {};
  for (const dia of DIAS_DEL_BOT) {
    if (formData.get(`${dia}_cerrado`) !== null) continue;
    const desdes = formData.getAll(`${dia}_desde`).map((v) => (typeof v === "string" ? v : ""));
    const hastas = formData.getAll(`${dia}_hasta`).map((v) => (typeof v === "string" ? v : ""));
    const rangos: { desde: string; hasta: string }[] = [];
    for (let i = 0; i < Math.max(desdes.length, hastas.length); i++) {
      const desde = desdes[i] ?? "";
      const hasta = hastas[i] ?? "";
      if (!desde && !hasta) continue;
      if (!HORA.test(desde) || !HORA.test(hasta)) return { error: "Completá las horas de cada día abierto, o marcalo como cerrado." };
      if (desde >= hasta) return { error: "En cada día, la hora de apertura tiene que ser anterior a la de cierre." };
      rangos.push({ desde, hasta });
    }
    if (rangos.length) horario[dia] = rangos;
  }
  if (Object.keys(horario).length === 0) return { error: "Elegí al menos un día con horario, o usá el horario de atención del bot." };
  return { horario };
}

/** Guardar la configuración (`PUT /panel/seguimiento/config`). Las horas solo viajan si cambiaron; vacías = volver a las habituales. */
export async function guardarConfigAction(persona: string, _previo: EstadoConfig, formData: FormData): Promise<EstadoConfig> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const claves = [...new Set(formData.getAll("motivo").filter((v): v is string => typeof v === "string" && /^[A-Z_]{1,30}$/.test(v)))];
  const motivos: { clave: string; activo?: boolean; intentos_horas?: number[] | null }[] = [];
  for (const clave of claves) {
    const m: { clave: string; activo?: boolean; intentos_horas?: number[] | null } = { clave };
    // Un motivo pausado o no disponible no se edita: ni encendido ni horas (su campo deshabilitado no viaja, y leerlo vacío
    // borraría las horas propias que tenía).
    if (formData.get(`motivo_${clave}_editable`) === null) continue;
    const ahora = formData.get(`motivo_${clave}_activo`) !== null;
    // Solo lo que cambió: guardar sin tocar no reactiva ni apaga nada por el camino.
    if (ahora !== (formData.get(`motivo_${clave}_activo_antes`) !== null)) m.activo = ahora;
    const crudas = texto(formData, `motivo_${clave}_horas`).trim();
    if (crudas !== texto(formData, `motivo_${clave}_horas_antes`).trim()) {
      if (crudas === "") m.intentos_horas = null;
      else {
        const horas = leerHoras(crudas);
        if (!horas) return { error: MENSAJE_HORAS };
        m.intentos_horas = horas;
      }
    }
    if (m.activo !== undefined || m.intentos_horas !== undefined) motivos.push(m);
  }
  const cuerpo: { motivos?: typeof motivos; horario?: Horario | null; tope_por_contacto_7d?: 1 | 2 } = {};
  if (motivos.length) cuerpo.motivos = motivos;
  // Volver al horario del bot solo si antes tenía uno propio: si ya usaba el del bot no hay nada que escribir.
  if (texto(formData, "horario_modo") === "bot") {
    if (texto(formData, "horario_modo_antes") === "propio") cuerpo.horario = null;
  }
  else if (texto(formData, "horario_modo") === "propio") {
    const h = leerHorario(formData);
    if ("error" in h) return h;
    cuerpo.horario = h.horario;
  }
  const tope = elegidos(formData, "tope", ["1", "2"] as const)[0];
  if (texto(formData, "tope") !== "" && !tope) return { error: "Elegí cuántos recordatorios como máximo recibe cada cliente por semana: 1 o 2." };
  if (tope && tope !== texto(formData, "tope_antes")) cuerpo.tope_por_contacto_7d = Number(tope) as 1 | 2;
  if (Object.keys(cuerpo).length === 0) return { hecho: "No había cambios para guardar." };
  try {
    await apiFetch("/panel/seguimiento/config", { method: "PUT", body: JSON.stringify(cuerpo) });
  } catch (error) {
    return errorDe(error, "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/seguimientos");
  return { hecho: "Guardamos los cambios." };
}

/** Reactivar un recordatorio que se pausó por la calidad del número (`activo: true` borra la pausa). */
export async function reactivarMotivoAction(persona: string, clave: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!/^[A-Z_]{1,30}$/.test(clave)) return { error: "Ese recordatorio no es válido." };
  try {
    await apiFetch("/panel/seguimiento/config", { method: "PUT", body: JSON.stringify({ motivos: [{ clave, activo: true }] }) });
  } catch (error) {
    return errorDe(error, "No pudimos reactivarlo ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/seguimientos");
  return { hecho: "Lo reactivamos." };
}

/** Cancelar un recordatorio programado: no sale ningún mensaje más. Si ya no estaba o ya terminó, se dice y la lista se relee. */
export async function cancelarSeguimientoAction(persona: string, id: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(id)) return { error: "Ese recordatorio no es válido." };
  let hecho = "Cancelamos el recordatorio: no va a salir ningún mensaje más.";
  try {
    await apiFetch(`/panel/seguimientos/${id}/cancelar`, { method: "POST" });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 404) hecho = "Ese recordatorio ya no estaba en la lista.";
    else if (error instanceof ErrorApi && error.status === 409) hecho = "Ese recordatorio ya había terminado.";
    else return errorDe(error, "No pudimos cancelarlo ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/seguimientos");
  return { hecho };
}

export type EstadoMarketing = EstadoAccion;
const ACCIONES_MARKETING = ["OTORGADO", "REVOCADO", "BAJA"] as const;

/** Registrar el consentimiento o la baja de un contacto, con una nota (5 a 200 caracteres) que queda guardada. */
export async function registrarMarketingAction(persona: string, contactoId: string, _previo: EstadoMarketing, formData: FormData): Promise<EstadoMarketing> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(contactoId)) return { error: "Ese contacto no es válido." };
  const accion = elegidos(formData, "accion", ACCIONES_MARKETING)[0];
  if (!accion) return { error: "Elegí qué querés registrar." };
  const nota = texto(formData, "nota").trim();
  if (nota.length < 5 || nota.length > 200) return { error: "Contá en pocas palabras por qué lo registrás: de 5 a 200 caracteres." };
  const cuerpo = accion === "BAJA" ? { baja: true, nota } : { consentimiento: accion, nota };
  try {
    await apiFetch(`/panel/contactos/${contactoId}/marketing`, { method: "POST", body: JSON.stringify(cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese contacto ya no está en tu empresa." };
    return errorDe(error, "No pudimos registrarlo ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/seguimientos");
  return { hecho: accion === "BAJA" ? "Registramos que no quiere recibir recordatorios. Se cancelaron los que tenía programados." : accion === "OTORGADO" ? "Registramos que aceptó recibir recordatorios." : "Registramos que ya no acepta recibir recordatorios." };
}
