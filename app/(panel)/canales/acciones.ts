"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { esRenovable } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";
import { CAMPOS } from "@/app/(consola)/empresas/[tenantId]/canales/campos";

/**
 * Renovar las credenciales de un canal de la propia empresa. Reglas del archivo:
 * - La renovación REEMPLAZA el objeto entero, así que se piden TODAS las claves del proveedor y se valida acá antes de
 *   llamar: mandar una sola le borraría las otras al canal (en Meta, `app_secret`: todos los entrantes se descartarían
 *   en silencio). La API lo vuelve a exigir (400).
 * - Ningún valor de credencial vuelve al navegador, ni en un error. Los textos son propios, elegidos por el status.
 * - Nada se loguea ni se interpola un valor.
 * - La sesión se juzga por la cookie antes de llamar a la API (R8). La empresa la pone la sesión, no la URL.
 */
export type EstadoRenovar = { error?: string; hecho?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(formData: FormData, nombre: string): string {
  const valor = formData.get(nombre);
  return typeof valor === "string" ? valor : "";
}

export async function renovarCredencialesAction(canalId: string, _previo: EstadoRenovar, formData: FormData): Promise<EstadoRenovar> {
  if (!(await leerSesion())) redirect("/entrar");
  if (!UUID.test(canalId)) return { error: "Ese canal no existe." };
  const proveedor = texto(formData, "proveedor");
  if (!esRenovable(proveedor)) {
    return { error: "Las credenciales de este canal las renueva el equipo de Conversa: escribinos y las cambiamos." };
  }
  const credenciales: Record<string, string> = {};
  const faltan: string[] = [];
  for (const campo of CAMPOS[proveedor]) {
    const valor = texto(formData, `cred_${campo.clave}`).trim();
    if (valor) credenciales[campo.clave] = valor;
    else faltan.push(campo.etiqueta);
  }
  if (faltan.length > 0) {
    return { error: `No se guardó nada. Faltan: ${faltan.join(", ")}. Las credenciales se reemplazan todas juntas: completá todos los campos.` };
  }

  try {
    // 204 sin cuerpo.
    await apiFetch(`/mi-empresa/canales/${canalId}/credenciales`, { method: "PATCH", body: JSON.stringify({ credenciales }) });
  } catch (error) {
    return { error: mensajeDeError(error) };
  }
  // Re-lee la pantalla: el estado del canal es del servidor, no de lo que acabamos de mandar.
  revalidatePath("/canales");
  return { hecho: true };
}

function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 409) {
      return "No se puede renovar este canal desde acá: sus credenciales las administra Conversa o las renueva nuestro equipo. Escribinos.";
    }
    if (error.status === 404) return "Ese canal ya no existe en tu empresa.";
    if (error.status === 400) return "No se guardó nada: revisá que no falte ninguna credencial.";
  }
  return "No pudimos guardar las credenciales ahora. Probá de nuevo en un momento.";
}
