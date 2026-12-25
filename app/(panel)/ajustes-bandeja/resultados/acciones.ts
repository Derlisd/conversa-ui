"use server";

import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/resultados";
type Datos = { nombre: string; orden: number; activo?: boolean };

/** La API no admite `activo` al crear: va solo cuando viene. */
const cuerpo = (d: Datos) => ({ nombre: String(d.nombre).trim(), orden: Number(d.orden), ...(typeof d.activo === "boolean" && { activo: d.activo }) });

export async function crearResultadoAction(datos: Datos): Promise<EstadoAccion> {
  return escribir("POST", "resultados", cuerpo({ nombre: datos.nombre, orden: datos.orden }), PANTALLA, "Creamos el resultado.");
}

export async function editarResultadoAction(id: string, datos: Datos): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("PATCH", `resultados/${id}`, cuerpo(datos), PANTALLA, "Guardamos el resultado.");
}

export async function eliminarResultadoAction(id: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("DELETE", `resultados/${id}`, undefined, PANTALLA, "Listo. Si ya se había usado, quedó archivado.");
}
