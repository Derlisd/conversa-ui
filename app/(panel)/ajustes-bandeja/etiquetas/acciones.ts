"use server";

import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/etiquetas";
type Datos = { nombre: string; color: string };
const cuerpo = (d: Datos) => ({ nombre: String(d.nombre).trim(), color: String(d.color) });

export async function crearEtiquetaAction(datos: Datos): Promise<EstadoAccion> {
  return escribir("POST", "etiquetas", cuerpo(datos), PANTALLA, "Creamos la etiqueta.");
}

export async function editarEtiquetaAction(id: string, datos: Datos): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("PATCH", `etiquetas/${id}`, cuerpo(datos), PANTALLA, "Guardamos la etiqueta.");
}

export async function eliminarEtiquetaAction(id: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("DELETE", `etiquetas/${id}`, undefined, PANTALLA, "Eliminamos la etiqueta.");
}
