import { finDeDia, inicioDeDia } from "@/lib/formato";
import type { EstadoEntrega } from "@/lib/operador";

/** Lo que filtra la pantalla; `RENDIDA` primero porque es a lo que lleva la alerta de "Hoy". */
export const FILTROS = ["RENDIDA", "PENDIENTE", "ENTREGADA", "CANCELADA", "todas"] as const;
export type Filtro = (typeof FILTROS)[number];

export const ETIQUETA_FILTRO: Record<Filtro, string> = {
  RENDIDA: "Rendidas",
  PENDIENTE: "Pendientes",
  ENTREGADA: "Entregadas",
  CANCELADA: "Canceladas",
  todas: "Todas",
};

export const ETIQUETA_ESTADO: Record<EstadoEntrega, string> = {
  PENDIENTE: "Pendiente",
  ENTREGADA: "Entregada",
  RENDIDA: "Rendida",
  CANCELADA: "Cancelada",
};

export const ETIQUETA_EVENTO: Record<string, string> = {
  MENSAJE_RECIBIDO: "Mensaje recibido",
  MENSAJE_ESTADO: "Acuse de estado",
};

export function filtroValido(valor: string | undefined): Filtro | null {
  return (FILTROS as readonly string[]).includes(valor ?? "") ? (valor as Filtro) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Los filtros de la API que no son el estado: un endpoint concreto y un rango de días. Lo que no es válido se descarta. */
export type FiltrosExtra = { webhook_id?: string; desde?: string; hasta?: string };

const dia = (v: string | undefined) => (v !== undefined && inicioDeDia(v) !== null ? v : undefined);

export function leerFiltrosExtra(crudos: { webhook_id?: string; desde?: string; hasta?: string }): FiltrosExtra {
  const webhook_id = crudos.webhook_id !== undefined && UUID.test(crudos.webhook_id) ? crudos.webhook_id : undefined;
  const desde = dia(crudos.desde);
  const hasta = dia(crudos.hasta);
  return { ...(webhook_id ? { webhook_id } : {}), ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) };
}

/** Los días como los pide la API: `desde` = 00:00 de Asunción de ese día; `hasta` = el último milisegundo del suyo (inclusivo). */
export function rangoParaApi(f: FiltrosExtra): { desde?: string; hasta?: string } {
  return {
    ...(f.desde ? { desde: inicioDeDia(f.desde)!.toISOString() } : {}),
    ...(f.hasta ? { hasta: finDeDia(f.hasta)!.toISOString() } : {}),
  };
}

/** `&webhook_id=…&desde=…&hasta=…` para pegar a un href que ya tiene `?`. */
export function consultaExtra(f: FiltrosExtra): string {
  return Object.entries(f)
    .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`)
    .join("");
}
