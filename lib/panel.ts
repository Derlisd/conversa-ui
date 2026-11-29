import "server-only";
import { redirect } from "next/navigation";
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
