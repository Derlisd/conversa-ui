import "server-only";
import { redirect } from "next/navigation";
import type { CanalTablero } from "./alertas";
import { apiFetch, ErrorApi } from "./api";

/** Donde vive el panel del tenant. Una sola fuente: el login y el 404 de la consola de operador mandan acá. */
export const RUTA_DEL_PANEL = "/mi-empresa";

/**
 * Respuesta de `GET /mi-empresa`. `techo_mensual` viene TAL CUAL de la columna: `null` o `0` son ilimitado
 * (`esIlimitado` en la API). La API no calcula porcentajes: los interpreta la pantalla (`BarraDeTecho`).
 */
export type MiEmpresa = {
  id: string;
  nombre: string;
  slug: string;
  estado: "ACTIVO" | "SUSPENDIDO";
  techo_mensual: number | null;
  consumo_del_mes: number;
};

/**
 * El espejo de `leerColeccionDeOperador` (ruling P2-G): la API responde **403** (no 404) a quien es de la empresa
 * pero no tiene el rol (`RolGuard`: el `AGENTE`). Con sesión viva eso significa "esta persona no tiene acceso al
 * panel de su empresa" y va a `/sin-acceso`. Un 401 (token vencido) NO se confunde con eso: se propaga.
 */
export async function leerMiEmpresa(): Promise<MiEmpresa> {
  try {
    return await apiFetch<MiEmpresa>("/mi-empresa");
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) redirect("/sin-acceso");
    throw error;
  }
}

/** Un canal tal como lo ve su dueño (`GET /mi-empresa/canales`): sin credenciales ni verify token, nunca. */
export type CanalDelPanel = CanalTablero & {
  identificador: string;
  credencial_modo: "TENANT" | "PLATAFORMA";
  /**
   * La respuesta a "¿le ofrezco el botón a ESTE canal?": proveedor renovable Y modo que no sea PLATAFORMA. La decide la
   * API; la consola no tiene una lista propia de proveedores.
   */
  renovable: boolean;
  /** Las claves que el proveedor necesita (también para un canal no renovable: es un hecho del conector). */
  credenciales_requeridas: string[];
};

/** `GET /mi-empresa/canales`: los canales de la empresa de la sesión, con lo que midió la sonda. */
export async function leerMisCanales(): Promise<CanalDelPanel[]> {
  try {
    return await apiFetch<CanalDelPanel[]>("/mi-empresa/canales");
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) redirect("/sin-acceso");
    throw error;
  }
}
