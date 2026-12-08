import "server-only";
import { redirect } from "next/navigation";
import { ErrorApi } from "@/lib/api";
import type { EstadoAccion } from "@/lib/formulario";

/** Los textos de rechazo del guard de rol (`Rol insuficiente para este endpoint.`, o el de Nest): no son un mensaje de negocio. */
const esRechazoDelGuard = (mensaje: string) => /^(rol insuficiente|forbidden resource)/i.test(mensaje);

function mensajeDelCuerpo(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null || !("message" in cuerpo)) return null;
  const m = (cuerpo as { message: unknown }).message;
  const texto = Array.isArray(m) ? m.find((x): x is string => typeof x === "string") : m;
  return typeof texto === "string" && texto.trim() ? texto.trim().slice(0, 240) : null;
}

/**
 * Lo que se le dice a la persona cuando la API rechaza una acción sobre el equipo. Las reglas de negocio de la API
 * (última persona ADMIN, una misma, una persona de otra empresa) vienen con su texto en castellano y ése es el que se muestra:
 * es lo único que explica POR QUÉ no se pudo. Sólo se muestra el `message` de un 400/403/404/409, acotado; nada más del cuerpo.
 * Un 403 del guard (`Rol insuficiente…`) (la sesión perdió el rol ADMIN) no es una regla de negocio: va a `/sin-acceso`, como los lectores del panel.
 * Todo lo demás (500, red caída, 401) da un texto propio.
 */
export function errorDeEquipo(error: unknown, fallo: string): EstadoAccion {
  if (!(error instanceof ErrorApi)) return { error: fallo };
  const mensaje = mensajeDelCuerpo(error.cuerpo);
  if (error.status === 403 && (!mensaje || esRechazoDelGuard(mensaje))) redirect("/sin-acceso");
  if (error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
  if ([400, 403, 404, 409].includes(error.status) && mensaje) return { error: mensaje };
  return { error: fallo };
}
