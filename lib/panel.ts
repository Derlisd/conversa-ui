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
};

/**
 * Los proveedores cuyas credenciales NO contienen el destino: renovarlas no le deja al cliente elegir a dónde se
 * conecta la API. Es una COPIA de `PROVEEDORES_RENOVABLES` (API, `capacidades.ts`): la API es la que decide (409), esto
 * sólo evita ofrecer un botón que va a fallar. Evolution y SMTP llevan el host en las credenciales: no entran.
 */
export const PROVEEDORES_RENOVABLES = ["META_CLOUD", "TWILIO_SMS"] as const;
export type ProveedorRenovable = (typeof PROVEEDORES_RENOVABLES)[number];

export function esRenovable(proveedor: string): proveedor is ProveedorRenovable {
  return (PROVEEDORES_RENOVABLES as readonly string[]).includes(proveedor);
}

/** `GET /mi-empresa/canales`: los canales de la empresa de la sesión, con lo que midió la sonda. */
export async function leerMisCanales(): Promise<CanalDelPanel[]> {
  try {
    return await apiFetch<CanalDelPanel[]>("/mi-empresa/canales");
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) redirect("/sin-acceso");
    throw error;
  }
}
