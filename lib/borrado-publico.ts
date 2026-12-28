import "server-only";
import { apiFetch, ErrorApi } from "./api";

export type EstadoBorrado = "PENDIENTE" | "EN_PROCESO" | "COMPLETA" | "RECHAZADA";
export interface PedidoDeBorrado {
  estado: EstadoBorrado;
  recibido_en: string;
  completado_en: string | null;
  /** Por qué no se aceptó, con un texto fijo pensado para la persona. */
  motivo?: string | null;
}

/** Hexadecimal de 128 bits: lo que no tiene esa forma no existe, y no hace falta preguntarle a la API. */
const CODIGO = /^[0-9a-f]{32}$/;

/** Cómo va un pedido de borrado. `null` si no existe: uno mal copiado y uno inventado contestan igual. */
export async function leerPedidoDeBorrado(codigo: string): Promise<PedidoDeBorrado | null> {
  const limpio = codigo.trim().toLowerCase();
  if (!CODIGO.test(limpio)) return null;
  try {
    return await apiFetch<PedidoDeBorrado>(`/publico/borrados/${limpio}`, { sinCredencial: true });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return null;
    throw error;
  }
}
