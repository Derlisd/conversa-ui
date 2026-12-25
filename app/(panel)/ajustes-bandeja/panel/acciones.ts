"use server";

import type { ConfigBandeja } from "@/lib/bandeja/ajustes";
import type { EstadoAccion } from "@/lib/formulario";
import { escribir } from "../escribir";

/** La lista va completa y en orden: una tarjeta que faltara volvería encendida al final. */
export async function guardarTarjetasAction(tarjetas: ConfigBandeja["tarjetas"]): Promise<EstadoAccion> {
  const lista = tarjetas.map(({ clave, activa }) => ({ clave: String(clave), activa: activa === true }));
  return escribir("PATCH", "ajustes", { tarjetas: lista }, "/ajustes-bandeja/panel", "Guardamos el panel del cliente.");
}
