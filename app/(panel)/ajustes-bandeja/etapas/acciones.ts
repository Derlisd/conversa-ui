"use server";

import type { EstadoAccion } from "@/lib/formulario";
import { escribir, idInvalido } from "../escribir";

const PANTALLA = "/ajustes-bandeja/etapas";
type Datos = { nombre: string; color: string };
const cuerpo = (d: Datos) => ({ nombre: String(d.nombre).trim(), color: String(d.color) });

export async function crearEtapaAction(persona: string, datos: Datos): Promise<EstadoAccion> {
  return escribir(persona, "POST", "etapas", cuerpo(datos), PANTALLA, "Creamos la etapa.");
}

export async function editarEtapaAction(persona: string, id: string, datos: Datos): Promise<EstadoAccion> {
  return idInvalido(id) ?? escribir(persona, "PATCH", `etapas/${id}`, cuerpo(datos), PANTALLA, "Guardamos la etapa.");
}

/** `ids`: todas las abiertas, en el orden nuevo. */
export async function ordenarEtapasAction(persona: string, ids: string[]): Promise<EstadoAccion> {
  return ids.map(idInvalido).find(Boolean) ?? escribir(persona, "PUT", "etapas/orden", { ids }, PANTALLA, "Cambiamos el orden.");
}

export async function eliminarEtapaAction(persona: string, id: string, moverA: string): Promise<EstadoAccion> {
  return idInvalido(id) ?? idInvalido(moverA) ?? escribir(persona, "DELETE", `etapas/${id}?mover_a=${moverA}`, undefined, PANTALLA, "Eliminamos la etapa.");
}
