"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- las acciones llevan la firma fija (previo, datos) de `useActionState`, aunque algunas no lean ninguno */

import { revalidatePath } from "next/cache";
import { apiFetch } from "@/lib/api";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, avisoDeBandeja, exigirSesion, textoDe, type EstadoAccion } from "../../accion";

/**
 * Las acciones sobre UNA persona de la empresa (Cambiar rol, Restablecer contraseña, Quitar de la empresa, Bloquear /
 * Desbloquear). Los dos ids vienen atados con `bind`.
 *
 * - **La contraseña nueva es un secreto de una sola vez**: va de la respuesta de la API al estado que vuelve al diálogo
 *   y a ningún otro lado (ni log, ni mensaje, ni URL, ni `revalidatePath`).
 * - Los mensajes de las reglas (último administrador, persona en otra empresa) los redacta la API: se muestran tal cual.
 */

const ROLES = ["ADMIN", "AGENTE"];
const SIN_PERSONA = "Esa persona ya no está en la empresa. Recargá la pantalla.";

async function llamar(tenantId: string, usuarioId: string, ruta: string, init: RequestInit, falla: string): Promise<{ estado: EstadoAccion } | { cuerpo: unknown }> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(usuarioId)) return { estado: { error: SIN_PERSONA } };
  try {
    return { cuerpo: await apiFetch<unknown>(ruta, init) };
  } catch (error) {
    return { estado: { error: mensajeDeApi(error, falla, { 404: SIN_PERSONA }) } };
  }
}

function refrescar(tenantId: string) {
  revalidatePath(`/empresas/${tenantId}`);
  revalidatePath("/empresas");
}

export async function cambiarRol(tenantId: string, usuarioId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rol = textoDe(formData, "rol");
  if (!ROLES.includes(rol)) return { error: "Elegí un rol." };
  const r = await llamar(tenantId, usuarioId, `/operador/empresas/${tenantId}/personas/${usuarioId}`, { method: "PATCH", body: JSON.stringify({ rol }) }, "No pudimos cambiar el rol ahora. Probá de nuevo en un momento.");
  if ("estado" in r) return r.estado;
  refrescar(tenantId);
  const aviso = avisoDeBandeja(r.cuerpo);
  return aviso ? { ok: true, aviso } : { ok: true };
}

export async function quitarPersona(tenantId: string, usuarioId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  const r = await llamar(tenantId, usuarioId, `/operador/empresas/${tenantId}/personas/${usuarioId}`, { method: "DELETE" }, "No pudimos quitar a la persona ahora. Probá de nuevo en un momento.");
  if ("estado" in r) return r.estado;
  refrescar(tenantId);
  const aviso = avisoDeBandeja(r.cuerpo);
  return aviso ? { ok: true, aviso } : { ok: true };
}

export async function restablecerContrasena(tenantId: string, usuarioId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  const r = await llamar(tenantId, usuarioId, `/operador/empresas/${tenantId}/personas/${usuarioId}/contrasena`, { method: "POST" }, "No pudimos restablecer la contraseña ahora. Probá de nuevo en un momento.");
  if ("estado" in r) return r.estado;
  const generada = (r.cuerpo as { password_generada?: unknown } | null)?.password_generada;
  if (typeof generada !== "string" || !generada) return { error: "La API no devolvió una contraseña nueva. La anterior sigue vigente: probá de nuevo." };
  return { ok: true, secreto: generada };
}

async function bloqueo(tenantId: string, usuarioId: string, accion: "bloquear" | "desbloquear"): Promise<EstadoAccion> {
  const r = await llamar(tenantId, usuarioId, `/operador/personas/${usuarioId}/${accion}`, { method: "POST" }, `No pudimos ${accion} a la persona ahora. Probá de nuevo en un momento.`);
  if ("estado" in r) return r.estado;
  refrescar(tenantId);
  const aviso = avisoDeBandeja(r.cuerpo);
  return aviso ? { ok: true, aviso } : { ok: true };
}

export async function bloquearPersona(tenantId: string, usuarioId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  return bloqueo(tenantId, usuarioId, "bloquear");
}

export async function desbloquearPersona(tenantId: string, usuarioId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  return bloqueo(tenantId, usuarioId, "desbloquear");
}
