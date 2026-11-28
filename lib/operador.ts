import "server-only";
import { redirect } from "next/navigation";
import { apiFetch, ErrorApi } from "./api";
import type { FilaTablero } from "./alertas";
import { inicioDeMes } from "./formato";

/**
 * Ruling P2-G: la consola se entera de que una persona NO es operadora por el
 * 404. El JWT no lo dice (los guards de la API resuelven al operador contra la
 * base, y un claim sería decorativo y quedaría viejo el día que se revoque el
 * acceso), así que **un 404 de `/operador/...` con sesión viva** significa "esta
 * persona no tiene acceso a la consola" y va a `/sin-acceso`. Sin esto, quien
 * escribe `/hoy` a mano ve una pantalla en blanco que se lee como "se rompió".
 *
 * Por qué es seguro leer el 404 así: la sesión ya se juzgó por la cookie
 * (`leerSesion()` en el layout, R8). Un token vencido nunca llega acá — sería
 * indistinguible de "no existe" y por eso no se usa el status para decidirlo.
 *
 * **Sólo para llamadas de colección** (`/operador/tablero`, `/operador/empresas`),
 * que para un operador nunca dan 404. Una llamada a un recurso concreto
 * (`/operador/empresas/:id/...`) SÍ da 404 legítimo para un operador cuando el
 * id no existe o es de otra empresa: esa no debe mandar a `/sin-acceso`.
 */
export async function leerColeccionDeOperador<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) redirect("/sin-acceso");
    throw error;
  }
}

/**
 * Una fila por empresa, todas, sin paginar: las alertas no se pueden calcular
 * sobre una página.
 *
 * Ruling P2-I: `desde` = 00:00 del día 1 del mes corriente (Asunción), `hasta` =
 * ahora. Sólo afecta a `mensajes_enviados`/`mensajes_fallados`; las alertas de
 * entregas y canal son siempre de 24 h.
 */
export function leerTablero(ahora: Date = new Date()): Promise<FilaTablero[]> {
  const consulta = new URLSearchParams({ desde: inicioDeMes(ahora).toISOString(), hasta: ahora.toISOString() });
  return leerColeccionDeOperador<FilaTablero[]>(`/operador/tablero?${consulta}`);
}

/** Una fila de `GET /operador/empresas`: la empresa y cuántos canales tiene. */
export type EmpresaListada = {
  id: string;
  nombre: string;
  slug: string;
  ruc: string | null;
  estado: "ACTIVO" | "SUSPENDIDO";
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  cantidad_canales: number;
};

export function leerEmpresas(): Promise<EmpresaListada[]> {
  return leerColeccionDeOperador<EmpresaListada[]>("/operador/empresas");
}
