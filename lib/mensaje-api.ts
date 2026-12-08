import { ErrorApi } from "./api";

/** Estados cuyo mensaje la API redacta para una persona (reglas de negocio y validación, en castellano). */
const CON_MENSAJE_DE_LA_API = new Set([400, 403, 409]);
const LARGO_MAX = 240;

/** El `message` del cuerpo de un error de Nest, si es un texto corto razonable. Nunca el cuerpo entero. */
export function mensajeDelCuerpo(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null || !("message" in cuerpo)) return null;
  const m = (cuerpo as { message: unknown }).message;
  const texto = Array.isArray(m) ? m.filter((x): x is string => typeof x === "string").join(" ") : m;
  if (typeof texto !== "string") return null;
  const limpio = texto.trim();
  return limpio && limpio.length <= LARGO_MAX ? limpio : null;
}

/**
 * Lo que se le muestra a la persona cuando una acción falla. Para 400/403/409 la API explica la regla («La empresa
 * tiene que tener al menos un administrador», «Esta persona también trabaja en otra empresa…»): se muestra ese
 * mensaje. Para el resto —y para todo lo que no sea un `ErrorApi`— sale de la tabla propia, nunca del cuerpo, que
 * puede traer detalles internos. `propios` pisa el texto de un status concreto.
 */
export function mensajeDeApi(error: unknown, alternativo: string, propios: Partial<Record<number, string>> = {}): string {
  if (!(error instanceof ErrorApi)) return alternativo;
  if (CON_MENSAJE_DE_LA_API.has(error.status)) {
    const delCuerpo = mensajeDelCuerpo(error.cuerpo);
    if (delCuerpo) return delCuerpo;
  }
  if (propios[error.status]) return propios[error.status]!;
  if (error.status === 429) return "Hiciste demasiados pedidos seguidos. Esperá un momento y probá de nuevo.";
  return alternativo;
}
