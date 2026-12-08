"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- firma fija (previo, datos) de `useActionState` */

import { revalidatePath } from "next/cache";
import { apiFetch } from "@/lib/api";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion, textoDe, type EstadoAccion } from "../accion";

/**
 * Operadores: quién puede entrar a esta consola.
 *
 * - **La contraseña generada para una persona nueva es un secreto de una sola vez**: va de la respuesta de la API al
 *   estado que vuelve al formulario y a ningún otro lado (ni log, ni mensaje, ni URL, ni `revalidatePath`).
 * - Las reglas (no quitarse a sí mismo, nunca dejar cero) las decide la API y su mensaje se muestra tal cual.
 */

export type EstadoAgregarOperador = EstadoAccion & { email?: string; /** `true` si se creó una persona nueva (con contraseña); `false` si ya existía y se promovió. */ creada?: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function agregarOperador(_previo: EstadoAgregarOperador, formData: FormData): Promise<EstadoAgregarOperador> {
  await exigirSesion();
  const email = textoDe(formData, "email").trim();
  if (!email) return { email, error: "Escribí el email de la persona." };
  if (!EMAIL.test(email)) return { email, error: "Ese email no parece válido." };
  let respuesta: { password_generada?: unknown } | null;
  try {
    respuesta = await apiFetch<{ password_generada?: unknown } | null>("/operador/operadores", { method: "POST", body: JSON.stringify({ email }) });
  } catch (error) {
    return { email, error: mensajeDeApi(error, "No pudimos agregar al operador ahora. Probá de nuevo en un momento.") };
  }
  revalidatePath("/operadores");
  const generada = respuesta?.password_generada;
  return typeof generada === "string" && generada ? { ok: true, email, creada: true, secreto: generada } : { ok: true, email, creada: false };
}

export async function quitarOperador(usuarioId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(usuarioId)) return { error: "Ese operador ya no existe. Recargá la pantalla." };
  try {
    await apiFetch(`/operador/operadores/${usuarioId}`, { method: "DELETE" });
  } catch (error) {
    return { error: mensajeDeApi(error, "No pudimos quitar al operador ahora. Probá de nuevo en un momento.", { 404: "Ese operador ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath("/operadores");
  return { ok: true };
}
