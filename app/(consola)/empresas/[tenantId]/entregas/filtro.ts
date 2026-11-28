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
