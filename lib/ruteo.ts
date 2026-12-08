import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { apiFetch, ErrorApi } from "./api";
import { RUTA_DEL_PANEL } from "./panel";
import { leerSesion } from "./sesion";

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

/** Cuántas personas se cargan de entrada en un selector; si hay más, el selector trae un buscador que consulta al servidor. */
export const PERSONAS_POR_SELECTOR = 100;

/** Las primeras personas de la empresa para los selectores y cuántas hay en total (`GET /mi-empresa/personas`, sólo ADMIN). */
export async function leerPersonasParaSelector(): Promise<{ items: { usuario_id: string; email: string }[]; total: number }> {
  const r = await apiFetch<{ items: { usuario_id: string; email: string }[]; total?: number }>(`/mi-empresa/personas?pagina=1&tamanio=${PERSONAS_POR_SELECTOR}`);
  const items = r.items.map((p) => ({ usuario_id: p.usuario_id, email: p.email }));
  return { items, total: typeof r.total === "number" ? r.total : items.length };
}

export type RolRuteo = "ADMIN" | "AGENTE" | null;

/**
 * El rol de quien mira, leído UNA vez por pedido de `GET personas/{yo}/atencion` (el JWT no lo lleva a propósito). `null` = no se pudo
 * saber (la pantalla se comporta como ADMIN y la API sigue siendo quien rechaza con 403, que cada lectura ya maneja).
 */
export const leerRol = cache(async (): Promise<RolRuteo> => {
  const sesion = await leerSesion();
  if (!sesion) return null;
  try {
    const r = await apiFetch<{ rol?: string }>(`/mi-empresa/ruteo/personas/${sesion.usuarioId}/atencion`);
    return r.rol === "ADMIN" || r.rol === "AGENTE" ? r.rol : null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});

/** Una parte de la pantalla que puede faltar sin tumbar el resto: cualquier fallo (403, 5xx) da `null`. Los redirects de Next se dejan pasar. */
export async function leerOpcional<T>(ruta: string): Promise<T | null> {
  try {
    return await apiFetch<T>(`/mi-empresa/ruteo/${ruta}`);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
