"use server";

import type { FiltrosVista, OrdenLista } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/vistas";
type Datos = { nombre: string; filtros: FiltrosVista; orden_lista: OrdenLista; equipo_id: string | null };

/** Los filtros los valida la API. */
export async function crearVistaAction({ nombre, filtros, orden_lista, equipo_id }: Datos): Promise<EstadoAccion> {
  return escribir("POST", "vistas", { nombre, filtros, orden_lista, de_empresa: true, ...(equipo_id && { equipo_id }) }, PANTALLA, "Creamos la vista.");
}

export async function editarVistaAction(id: string, { nombre, filtros, orden_lista, equipo_id }: Datos): Promise<EstadoAccion> {
  // Acá `equipo_id` nulo va siempre: es como se vuelve de un equipo a «todos».
  return idInvalido(id) ?? escribir("PATCH", `vistas/${id}`, { nombre, filtros, orden_lista, equipo_id }, PANTALLA, "Guardamos la vista.");
}

export async function eliminarVistaAction(id: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("DELETE", `vistas/${id}`, undefined, PANTALLA, "Eliminamos la vista.");
}
