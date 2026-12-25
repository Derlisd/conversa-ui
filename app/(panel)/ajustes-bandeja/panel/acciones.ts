"use server";

import { revalidatePath } from "next/cache";
import { exigirAdmin, type ConfigBandeja } from "@/lib/bandeja/ajustes";
import type { EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { escribir } from "../escribir";

const PANTALLA = "/ajustes-bandeja/panel";
const limpiar = (tarjetas: ConfigBandeja["tarjetas"]) => tarjetas.map(({ clave, activa }) => ({ clave, activa: activa === true }));

/**
 * La lista va completa y en orden (una tarjeta que faltara volvería encendida al final), así que antes de reemplazarla se mira que
 * siga como estaba cuando se abrió (`vistas`): si no, se pisaría lo que cambió otra persona.
 */
export async function guardarTarjetasAction(persona: string, tarjetas: ConfigBandeja["tarjetas"], vistas: ConfigBandeja["tarjetas"]): Promise<EstadoAccion> {
  // Antes de comparar: el panel de otra empresa siempre se ve distinto.
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const actual = await exigirAdmin();
  if (JSON.stringify(limpiar(actual.tarjetas)) !== JSON.stringify(limpiar(vistas))) {
    revalidatePath(PANTALLA);
    return { error: "Alguien cambió el panel desde que lo abriste. Revisalo y guardá de nuevo." };
  }
  return escribir(persona, "PATCH", "ajustes", { tarjetas: limpiar(tarjetas) }, PANTALLA, "Guardamos el panel del cliente.");
}
