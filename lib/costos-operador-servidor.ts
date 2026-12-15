import "server-only";
import { notFound } from "next/navigation";
import { ErrorApi, apiFetch } from "./api";
import type { AvisoGasto, AvisosDeEmpresa } from "./avisos-gasto";
import type { CondicionesHolding, DetalleCostosEmpresa, FaltanteTarifa, FilaCostosEmpresa, Tarifa } from "./costos-operador";
import { comoPagina, consultaParaApi, type Consulta, type Pagina } from "./listado";
import { leerColeccionDeOperador, sinCupo } from "./operador";

/**
 * Lecturas de los costos del holding. Las colecciones (lista, tarifas, faltantes) nunca dan 404 a un operador: un 404 quiere decir que
 * la sesión no es de operador y `leerColeccionDeOperador` manda al panel de la empresa. Los recursos de UNA empresa sí pueden dar 404
 * (id inventado o ajeno) y eso es `notFound()`.
 */

export function leerCostosEmpresas(consulta: Consulta, mes: string): Promise<Pagina<FilaCostosEmpresa>> {
  const p = consultaParaApi(consulta);
  p.delete("mes");
  p.set("mes", mes);
  return leerColeccionDeOperador<Pagina<FilaCostosEmpresa>>(`/operador/costos?${p}`);
}

async function leerDeEmpresa<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

export const leerDetalleCostos = (tenantId: string, mes: string) => leerDeEmpresa<DetalleCostosEmpresa>(`/operador/costos/${tenantId}?mes=${encodeURIComponent(mes)}`);
export const leerCondiciones = (tenantId: string) => leerDeEmpresa<CondicionesHolding>(`/operador/empresas/${tenantId}/costos/condiciones`);

export async function leerTarifas(consulta: Consulta): Promise<Pagina<Tarifa>> {
  return comoPagina(await leerColeccionDeOperador<Pagina<Tarifa>>(`/operador/tarifas?${consultaParaApi(consulta)}`), consulta);
}

/** `faltantes` es un objeto paginado (`{ items, total, pagina, tamanio }`), no un arreglo. */
export function leerFaltantes(mes: string, q: string, pagina: number, tamanio: number): Promise<Pagina<FaltanteTarifa>> {
  const p = new URLSearchParams({ mes, pagina: String(pagina), tamanio: String(tamanio) });
  if (q) p.set("q", q);
  return leerColeccionDeOperador<Pagina<FaltanteTarifa>>(`/operador/tarifas/faltantes?${p}`);
}

/** Avisos de gasto vigentes (incluye los de uso interno) de las empresas de la página que se está mirando (hasta 100). */
export async function leerAvisosHolding(tenantIds: string[]): Promise<AvisosDeEmpresa[]> {
  if (tenantIds.length === 0) return [];
  const p = new URLSearchParams({ tenant_ids: tenantIds.join(",") });
  return (await leerColeccionDeOperador<{ empresas: AvisosDeEmpresa[] }>(`/operador/costos/avisos?${p}`)).empresas;
}

export async function leerAvisosDeEmpresa(tenantId: string): Promise<AvisoGasto[]> {
  return (await leerDeEmpresa<{ avisos: AvisoGasto[] }>(`/operador/empresas/${tenantId}/costos/avisos`)).avisos;
}
