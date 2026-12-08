import "server-only";
import { redirect } from "next/navigation";
import { apiFetch, ErrorApi } from "./api";
import { RUTA_DEL_PANEL } from "./panel";

/** La ruta del panel de ruteo a la que va quien no es ADMIN cuando pide una pantalla de ADMIN: el tablero lo ven los dos roles. */
export const RUTA_RUTEO_PARA_AGENTE = "/ruteo/tablero";

/**
 * Lee de `/mi-empresa/ruteo/<ruta>` con la sesión del panel. 401 → `/mi-empresa` (empresa suspendida o sesión sin membresía, como las
 * otras secciones). 403: en una pantalla sólo de ADMIN (`soloAdmin`) el AGENTE va al tablero, que sí es suyo; en las demás es `/sin-acceso`.
 * El resto (502 Chatwoot caído, 503 ERP caído) se propaga: cada pantalla decide si lo dice o cae en `error.tsx`.
 */
export async function leerRuteo<T>(ruta: string, opciones: { soloAdmin?: boolean } = {}): Promise<T> {
  try {
    return await apiFetch<T>(`/mi-empresa/ruteo/${ruta}`);
  } catch (error) {
    if (error instanceof ErrorApi) {
      if (error.status === 403) redirect(opciones.soloAdmin ? RUTA_RUTEO_PARA_AGENTE : "/sin-acceso");
      if (error.status === 401) redirect(RUTA_DEL_PANEL);
    }
    throw error;
  }
}

/** Igual que `leerRuteo` pero un 403 devuelve `null` (una parte de la pantalla que sólo ve el ADMIN). */
export async function leerRuteoSiAdmin<T>(ruta: string): Promise<T | null> {
  try {
    return await apiFetch<T>(`/mi-empresa/ruteo/${ruta}`);
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) return null;
    if (error instanceof ErrorApi && error.status === 401) redirect(RUTA_DEL_PANEL);
    throw error;
  }
}

/** Las personas de la empresa para los selectores (`GET /mi-empresa/personas`, sólo ADMIN; hasta 100). */
export async function leerPersonasParaSelector(): Promise<{ usuario_id: string; email: string }[]> {
  const r = await apiFetch<{ items: { usuario_id: string; email: string }[] }>("/mi-empresa/personas?pagina=1&tamanio=100");
  return r.items.map((p) => ({ usuario_id: p.usuario_id, email: p.email }));
}
