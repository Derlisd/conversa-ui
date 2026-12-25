"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { errorDeEquipo } from "./errores";

/**
 * Las acciones del ADMIN sobre las personas de SU empresa (`/mi-empresa/personas…`). Reglas del archivo:
 * - **La contraseña generada existe sólo en la respuesta** (alta y restablecer) y se devuelve UNA vez, para `CajaSecreto`. No se guarda,
 *   no se loguea ni viaja a la URL; la lista se relee sin ella.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8); la empresa la pone la sesión, nunca el formulario.
 * - Los rechazos de la API (última persona ADMIN, una misma, otra empresa) se dicen con su texto (ver `errorDeEquipo`).
 */
export type EstadoInvitacion = {
  error?: string;
  recargar?: boolean;
  /** Hay `password` si la persona es nueva; sin ella, ya tenía cuenta y conserva su contraseña. */
  invitada?: { email: string; rol: string; rolPedido: string; password?: string };
};
export type EstadoClave = EstadoAccion & { password?: string };

/**
 * `bandeja: 'error'`: el cambio quedó hecho en Novasis Conecta pero Chatwoot no se enteró. No se deshace: se dice, para que no pase por completo.
 * `sincronizada` y `sin_bandeja` no necesitan aviso.
 */
function avisoDeBandeja(bandeja: unknown): string {
  return bandeja === "error" ? " Ojo: no pudimos actualizar su acceso a la bandeja de Chatwoot; avisale al soporte." : "";
}

/** Un 404 es «esa persona no pertenece a tu empresa» (ajena, o ya quitada por otro ADMIN): se relee la lista y se dice con el texto de la API. */
function alReleer(error: unknown, fallo: string): EstadoAccion {
  if (error instanceof ErrorApi && error.status === 404) revalidatePath("/equipo");
  return errorDeEquipo(error, fallo);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function invitarPersonaAction(persona: string, _previo: EstadoInvitacion, formData: FormData): Promise<EstadoInvitacion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const email = texto(formData, "email").trim();
  const rol = texto(formData, "rol");
  if (!EMAIL.test(email) || email.length > 200) return { error: "Escribí un email válido, como nombre@empresa.com." };
  if (rol !== "ADMIN" && rol !== "AGENTE") return { error: "Elegí el rol de la persona." };

  let respuesta: { email?: unknown; rol?: unknown; password_generada?: unknown } | undefined;
  try {
    respuesta = await apiFetch("/mi-empresa/personas", { method: "POST", body: JSON.stringify({ email, rol }) });
  } catch (error) {
    return { error: errorDeEquipo(error, "No pudimos invitar a la persona ahora. Probá de nuevo en un momento.").error };
  }
  revalidatePath("/equipo");
  const password = typeof respuesta?.password_generada === "string" && respuesta.password_generada ? respuesta.password_generada : undefined;
  return { invitada: { email, rol: typeof respuesta?.rol === "string" ? respuesta.rol : rol, rolPedido: rol, password } };
}

/** Cambia el rol. Sirve para el diálogo (`FormData` armado a mano) y para el formulario sin JavaScript (`bind(null, id)`). */
export async function cambiarRolAction(persona: string, usuarioId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  const rol = texto(formData, "rol");
  if (rol !== "ADMIN" && rol !== "AGENTE") return { error: "Elegí el rol de la persona." };
  let respuesta: { bandeja?: unknown } | undefined;
  try {
    respuesta = await apiFetch(`/mi-empresa/personas/${usuarioId}`, { method: "PATCH", body: JSON.stringify({ rol }) });
  } catch (error) {
    return alReleer(error, "No pudimos cambiar el rol ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/equipo");
  return { hecho: (rol === "ADMIN" ? "Ahora tiene el rol Administrador." : "Ahora es agente.") + avisoDeBandeja(respuesta?.bandeja) };
}

/** Saca a la persona de ESTA empresa (no toca su cuenta ni otras empresas). Una persona que ya no está (404) no es un error. */
export async function quitarPersonaAction(persona: string, usuarioId: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  let respuesta: { bandeja?: unknown } | undefined;
  try {
    respuesta = await apiFetch(`/mi-empresa/personas/${usuarioId}`, { method: "DELETE" });
  } catch (error) {
    return alReleer(error, "No pudimos quitar a la persona ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/equipo");
  return { hecho: "Quitaste a la persona: ya no puede entrar a esta empresa." + avisoDeBandeja(respuesta?.bandeja) };
}

/** Genera una contraseña nueva y la devuelve UNA vez. */
export async function restablecerContrasenaAction(persona: string, usuarioId: string): Promise<EstadoClave> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  let respuesta: { password_generada?: unknown } | undefined;
  try {
    respuesta = await apiFetch(`/mi-empresa/personas/${usuarioId}/contrasena`, { method: "POST" });
  } catch (error) {
    return errorDeEquipo(error, "No pudimos restablecer la contraseña ahora. Probá de nuevo en un momento.");
  }
  if (typeof respuesta?.password_generada !== "string" || !respuesta.password_generada) return { error: "No pudimos restablecer la contraseña ahora. Probá de nuevo en un momento." };
  return { hecho: "Generamos una contraseña nueva.", password: respuesta.password_generada };
}
