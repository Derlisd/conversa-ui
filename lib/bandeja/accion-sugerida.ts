import type { AccionSugerida } from "./tipos";

/** En la zona de quien mira, como el campo donde se cambia. */
const corta = new Intl.DateTimeFormat("es-PY", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Lo que dice el botón: exactamente lo que va a pasar al tocarlo. */
export function textoDeAccion(accion: AccionSugerida): string {
  if (accion.tipo === "ETAPA") return `Pasar a ${accion.etapa.nombre}`;
  if (accion.tipo === "RECORDAR") return `Recordar el ${corta.format(new Date(accion.hasta))}`;
  return "Preparar respuesta";
}
