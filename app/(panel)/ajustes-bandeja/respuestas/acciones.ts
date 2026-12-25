"use server";

import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/respuestas";
type Datos = { atajo: string; titulo: string; texto: string; equipo_id: string | null };
const cuerpo = (d: Datos) => ({ atajo: String(d.atajo), titulo: String(d.titulo), texto: String(d.texto), equipo_id: d.equipo_id ?? null });

export async function crearRespuestaAction(persona: string, datos: Datos): Promise<EstadoAccion> {
  return escribir(persona, "POST", "respuestas", cuerpo(datos), PANTALLA, "Creamos la respuesta rápida.");
}

export async function editarRespuestaAction(persona: string, id: string, datos: Datos): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir(persona, "PATCH", `respuestas/${id}`, cuerpo(datos), PANTALLA, "Guardamos la respuesta rápida.");
}

export async function eliminarRespuestaAction(persona: string, id: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir(persona, "DELETE", `respuestas/${id}`, undefined, PANTALLA, "Eliminamos la respuesta rápida.");
}
