"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { texto, type EstadoAccion } from "@/lib/formulario";
import { leerSesion } from "@/lib/sesion";
import { errorDeCostos } from "./errores";

/**
 * Acciones de la pantalla de costos (solo ADMIN: la API lo juzga). Reglas del archivo:
 * - La empresa sale de la sesión, nunca del formulario.
 * - **La clave de IA entra y no vuelve:** no se guarda, no se loguea ni viaja a la URL, y el estado que devuelven estas acciones
 *   nunca la contiene (ni dentro de un texto de error de la API).
 * - «Sin tope» es `null`. Los valores se validan acá antes de llamar a la API.
 */

const FALLO_TOPES = "No pudimos guardar los topes ahora. Probá de nuevo en un momento.";
const FALLO_CLAVE = "No pudimos guardar la clave ahora. Probá de nuevo en un momento.";

export async function guardarTopesAction(_previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  const campos = texto(formData, "campos").split(",");
  const cuerpo: { al_agotar?: "DERIVAR" | "EXTRA"; tope_extra_empresa?: number | null; tope_clave_propia_usd?: string | null } = {};

  const alAgotar = texto(formData, "al_agotar");
  if (alAgotar) {
    if (alAgotar !== "DERIVAR" && alAgotar !== "EXTRA") return { error: "Elegí qué hacer cuando se acaben las respuestas incluidas." };
    cuerpo.al_agotar = alAgotar;
  }
  if (campos.includes("extra")) {
    const v = texto(formData, "tope_extra_empresa").trim();
    if (v === "") cuerpo.tope_extra_empresa = null;
    else if (!/^\d{1,7}$/.test(v) || Number(v) > 1_000_000) return { error: "El tope de respuestas extra tiene que ser un número entero, de 0 en adelante. Para no poner tope, dejalo vacío." };
    else cuerpo.tope_extra_empresa = Number(v);
  }
  if (campos.includes("clave")) {
    const v = texto(formData, "tope_clave_propia_usd").trim().replace(",", ".");
    if (v === "") cuerpo.tope_clave_propia_usd = null;
    else if (!/^\d{1,14}(\.\d{1,4})?$/.test(v) || Number(v) <= 0) return { error: "El tope con tu clave propia tiene que ser un monto en dólares mayor a 0, con hasta 4 decimales. Para no poner tope, dejalo vacío." };
    else cuerpo.tope_clave_propia_usd = v;
  }
  if (Object.keys(cuerpo).length === 0) return { error: "No hay nada para guardar." };

  try {
    await apiFetch("/panel/costos/topes", { method: "PUT", body: JSON.stringify(cuerpo) });
  } catch (error) {
    return errorDeCostos(error, FALLO_TOPES);
  }
  revalidatePath("/costos");
  return { hecho: "Guardamos tus topes." };
}

/** La forma que acepta la API (`GuardarClaveIaDto`): hasta 200 caracteres y ningún espacio. */
const FORMA_CLAVE = /^\S{1,200}$/;

export async function guardarClaveAction(_previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  const clave = texto(formData, "clave").trim();
  if (!FORMA_CLAVE.test(clave)) return { error: "Pegá la clave completa: hasta 200 caracteres y sin espacios." };
  try {
    await apiFetch("/panel/costos/clave-ia", { method: "PUT", body: JSON.stringify({ clave }) });
  } catch (error) {
    return errorDeCostos(error, FALLO_CLAVE, [clave]);
  }
  revalidatePath("/costos");
  return { hecho: "Probamos la clave y la guardamos. Desde ahora, las respuestas de IA usan tu cuenta del proveedor." };
}

export async function probarClaveAction(): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  let estado: { estado?: unknown; motivo?: unknown } | undefined;
  try {
    estado = await apiFetch("/panel/costos/clave-ia/probar", { method: "POST" });
  } catch (error) {
    return errorDeCostos(error, "No pudimos probar la clave ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/costos");
  if (estado?.estado === "RECHAZADA") {
    return { error: estado.motivo === "SIN_SALDO" ? "La clave no tiene saldo. Cargá saldo en tu cuenta del proveedor y probá de nuevo." : "El proveedor no aceptó la clave. Guardá una nueva." };
  }
  return { hecho: "La clave funciona." };
}

export async function borrarClaveAction(): Promise<EstadoAccion> {
  if (!(await leerSesion())) redirect("/entrar");
  try {
    await apiFetch("/panel/costos/clave-ia", { method: "DELETE" });
  } catch (error) {
    return errorDeCostos(error, "No pudimos borrar la clave ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/costos");
  return { hecho: "Borramos la clave. Las respuestas vuelven a usar el plan de Novasis." };
}
