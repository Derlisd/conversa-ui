"use server";

import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/respuestas";
type Datos = { atajo: string; titulo: string; texto: string; equipo_id: string | null };
const cuerpo = (d: Datos) => ({ atajo: String(d.atajo), titulo: String(d.titulo), texto: String(d.texto), equipo_id: d.equipo_id ?? null });

export async function crearRespuestaAction(datos: Datos): Promise<EstadoAccion> {
  return escribir("POST", "respuestas", cuerpo(datos), PANTALLA, "Creamos la respuesta rápida.");
}

export async function editarRespuestaAction(id: string, datos: Datos): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("PATCH", `respuestas/${id}`, cuerpo(datos), PANTALLA, "Guardamos la respuesta rápida.");
}

export async function eliminarRespuestaAction(id: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir("DELETE", `respuestas/${id}`, undefined, PANTALLA, "Eliminamos la respuesta rápida.");
}
