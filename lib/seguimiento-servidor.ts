import "server-only";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { ErrorApi, apiFetch } from "./api";
import { sinCupo } from "./operador";
import { RUTA_DEL_PANEL, irASinAccesoSi403 } from "./panel";
import { consultaParaApi, type Consulta, type Pagina } from "./listado";
import type { ConfigSeguimiento, FilaSeguimiento, ResumenSeguimiento } from "./seguimiento";

/**
 * Lecturas de los recordatorios del panel (solo ADMIN). 403 → `/sin-acceso`; 401 → `/mi-empresa` (la empresa suspendida).
 * Un 404 es una API que todavía no tiene los recordatorios: se devuelve `null` y la pantalla se oculta (no es un error).
 */
async function leer<T>(ruta: string): Promise<T | null> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 401) redirect(RUTA_DEL_PANEL);
    if (error instanceof ErrorApi && error.status === 404) return null;
    throw error;
  }
}

/**
 * ¿Quien mira es ADMIN? El JWT no lleva el rol: se averigua con la única lectura que es solo de administradores (`/mi-empresa/personas`),
 * como en `integracion-crm`. El AGENTE (403) ve la lista de recordatorios en solo lectura. Una falla de otra causa cuenta como ADMIN:
 * la pantalla pide config y resumen, y si la API rechaza, cada lectura lo maneja.
 */
export async function esAdministrador(): Promise<boolean> {
  try {
    await apiFetch("/mi-empresa/personas?pagina=1&tamanio=1");
    return true;
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) return false;
    unstable_rethrow(error);
    return true;
  }
}

export const leerConfigSeguimiento = () => leer<ConfigSeguimiento>("/panel/seguimiento/config");
export const leerResumenSeguimiento = (mes: string) => leer<ResumenSeguimiento>(`/panel/seguimientos/resumen?mes=${encodeURIComponent(mes)}`);
export const leerSeguimientos = (c: Consulta) => leer<Pagina<FilaSeguimiento>>(`/panel/seguimientos?${consultaParaApi(c)}`);

/**
 * ¿Esta API tiene recordatorios? Lo usa el riel: una API vieja (404) no muestra la sección. Cualquier otra falla (red, 5xx,
 * sin permiso) deja la sección a la vista: la pantalla dice qué pasó. Nunca lanza.
 */
export async function hayRecordatorios(): Promise<boolean> {
  try {
    await apiFetch("/panel/seguimientos?pagina=1&tamanio=1");
    return true;
  } catch (error) {
    return !(error instanceof ErrorApi && error.status === 404);
  }
}

// ---- consola del operador (solo lectura) ----------------------------------------------------------------------------------

/** Una empresa concreta: un 404 es una empresa inventada o ajena, una API sin recordatorios o una sesión que no es de operador. */
async function leerDeEmpresa<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}
export const leerConfigDeEmpresa = (tenantId: string) => leerDeEmpresa<ConfigSeguimiento>(`/operador/empresas/${tenantId}/seguimiento/config`);
export const leerSeguimientosDeEmpresa = (tenantId: string, c: Consulta) => leerDeEmpresa<Pagina<FilaSeguimiento>>(`/operador/empresas/${tenantId}/seguimientos?${consultaParaApi(c)}`);
