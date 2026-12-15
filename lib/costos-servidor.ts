import "server-only";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "./api";
import type { AvisoGasto } from "./avisos-gasto";
import type { ConsultaCostos, EstadoClaveIa, FilaConversacion, Pagina, RespuestaDeConversacion, ResumenCostos, TopesCostos } from "./costos";
import { RUTA_DEL_PANEL, irASinAccesoSi403 } from "./panel";

/**
 * Lecturas de la pantalla de costos (solo ADMIN): 403 → `/sin-acceso`; un 401 → `/mi-empresa` (la empresa suspendida da 401 y esa
 * pantalla dice por qué). El resto se propaga a la pantalla de error del panel.
 */
async function leer<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 401) redirect(RUTA_DEL_PANEL);
    throw error;
  }
}

export const leerResumenCostos = (mes: string) => leer<ResumenCostos>(`/panel/costos/resumen?mes=${encodeURIComponent(mes)}`);

export function leerConversacionesCostos(c: ConsultaCostos) {
  const p = new URLSearchParams({ mes: c.mes, pagina: String(c.pagina), tamanio: String(c.tamanio), orden: c.orden, dir: c.dir });
  if (c.q) p.set("q", c.q);
  if (c.habilidad) p.set("habilidad", c.habilidad);
  return leer<Pagina<FilaConversacion>>(`/panel/costos/conversaciones?${p}`);
}

/** Avisos de gasto vigentes del mes en curso (solo los que la empresa puede ver). */
export const leerAvisosCostos = async () => (await leer<{ avisos: AvisoGasto[] }>("/panel/costos/avisos")).avisos;

export const leerTopesCostos = () => leer<TopesCostos>("/panel/costos/topes");

export function leerRespuestasDeConversacion(id: string, mes: string | null, pagina: number, tamanio: number) {
  const p = new URLSearchParams({ pagina: String(pagina), tamanio: String(tamanio) });
  if (mes) p.set("mes", mes);
  return leer<Pagina<RespuestaDeConversacion>>(`/panel/costos/conversaciones/${encodeURIComponent(id)}/respuestas?${p}`);
}

/** El estado de la clave propia, o `null` si el interruptor está apagado (404): entonces la tarjeta no se muestra. */
export async function leerClaveIa(): Promise<EstadoClaveIa | null> {
  try {
    return await leer<EstadoClaveIa>("/panel/costos/clave-ia");
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return null;
    throw error;
  }
}
