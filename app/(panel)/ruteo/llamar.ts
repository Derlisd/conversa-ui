import "server-only";
import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { errorDeEquipo } from "../equipo/errores";

export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string };

/**
 * El paso común de las acciones del panel de ruteo: sesión por la cookie (R8), una llamada a `/mi-empresa/ruteo/<ruta>` y el rechazo
 * de la API dicho con su texto (400/403/404/409 traen el mensaje en castellano; el resto, el `fallo`). Un 403 del guard va a `/sin-acceso`.
 */
export async function llamar<T = unknown>(metodo: "POST" | "PUT" | "PATCH" | "DELETE", ruta: string, cuerpo: unknown, fallo: string): Promise<Resultado<T>> {
  if (!(await leerSesion())) redirect("/entrar");
  try {
    const datos = await apiFetch<T>(`/mi-empresa/ruteo/${ruta}`, { method: metodo, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) });
    return { ok: true, datos };
  } catch (error) {
    return { ok: false, error: errorDeEquipo(error, fallo).error ?? fallo };
  }
}

/** Un campo numérico del formulario: vacío = `null`; algo que no es un entero = `NaN` (la acción lo rechaza con su texto). */
export function numeroOpcional(valor: FormDataEntryValue | null): number | null {
  if (typeof valor !== "string" || valor.trim() === "") return null;
  return /^\d{1,6}$/.test(valor.trim()) ? Number(valor.trim()) : Number.NaN;
}
