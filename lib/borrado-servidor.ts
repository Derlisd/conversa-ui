import "server-only";
import { notFound, redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "./api";
import type { Pedido } from "./borrado";
import { consultaParaApi, type Consulta, type Pagina } from "./listado";
import { RUTA_DEL_PANEL, irASinAccesoSi403 } from "./panel";

/** La lista de pedidos de borrado (solo ADMIN). 403 → `/sin-acceso`; 401 → `/mi-empresa`; una API que todavía no la tiene, 404. */
export async function leerPedidos(c: Consulta): Promise<Pagina<Pedido>> {
  try {
    return await apiFetch<Pagina<Pedido>>(`/mi-empresa/borrados?${consultaParaApi(c)}`);
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 401) redirect(RUTA_DEL_PANEL);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}
