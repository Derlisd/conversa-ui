import "server-only";
import { redirect } from "next/navigation";
import { ErrorApi } from "@/lib/api";
import type { EstadoAccion } from "@/lib/formulario";

const esRechazoDelGuard = (mensaje: string) => /^(rol insuficiente|forbidden resource)/i.test(mensaje);

/** Una respuesta de texto (no JSON), p. ej. el 400 de Express por un JSON mal formado: sin etiquetas, solo la primera línea. */
function textoPlano(crudo: string): string | null {
  const linea = crudo.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").split("\n")[0]?.trim();
  return linea || null;
}

function mensajeDelCuerpo(cuerpo: unknown, estado: number): string | null {
  if (typeof cuerpo === "string") return estado === 400 ? textoPlano(cuerpo) : null;
  if (typeof cuerpo !== "object" || cuerpo === null || !("message" in cuerpo)) return null;
  const m = (cuerpo as { message: unknown }).message;
  const texto = Array.isArray(m) ? m.find((x): x is string => typeof x === "string") : m;
  return typeof texto === "string" && texto.trim() ? texto.trim() : null;
}

/**
 * Lo que se dice cuando la API rechaza una acción de costos. Las reglas de negocio (por encima del máximo del plan, sin permiso
 * de respuestas extra, clave inválida o sin saldo) llegan con su texto en castellano y ése se muestra, acotado. `ocultar` son
 * valores que no pueden aparecer en la respuesta (la clave que se acaba de escribir): si el texto de la API los repitiera, se
 * descarta el texto y se dice el genérico. Un 400 con cuerpo de texto (no JSON: Express ante un JSON mal formado) también muestra su
 * primera línea, sin etiquetas. Un 403 del guard va a `/sin-acceso`.
 */
export function errorDeCostos(error: unknown, fallo: string, ocultar: readonly string[] = []): EstadoAccion {
  if (!(error instanceof ErrorApi)) return { error: fallo };
  let mensaje = mensajeDelCuerpo(error.cuerpo, error.status);
  // Primero se busca el valor en el mensaje ENTERO y después se corta: una clave pasada el carácter 240 no se escapa.
  if (mensaje && ocultar.some((o) => o && mensaje!.includes(o))) mensaje = null;
  if (mensaje) mensaje = mensaje.slice(0, 240);
  if (error.status === 403 && (!mensaje || esRechazoDelGuard(mensaje))) redirect("/sin-acceso");
  // El tope por empresa de pruebas de la clave (5 por hora) dice cuánto falta: el genérico de «un minuto» sería mentira.
  if (error.status === 429 && mensaje && (error.cuerpo as { codigo?: unknown } | null)?.codigo === "CLAVE_DEMASIADAS_PRUEBAS") return { error: mensaje };
  if (error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
  if ([400, 409, 503].includes(error.status) && mensaje) return { error: mensaje };
  return { error: fallo };
}
