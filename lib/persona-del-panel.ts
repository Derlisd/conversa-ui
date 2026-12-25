import "server-only";
import { redirect } from "next/navigation";
import { personaDe } from "./bandeja/persona-servidor";
import { leerSesion } from "./sesion";

const OTRA_PERSONA = "En este navegador se entró con otra empresa u otra persona después de abrir esta pantalla. No guardamos nada. Recargá la página para seguir.";

/** Para quién se dibuja una pantalla del panel (`<empresa>:<usuario>`), según la sesión. Sin sesión, a `/entrar`. */
export async function leerPersona(): Promise<string> {
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  return personaDe(sesion);
}

/**
 * Lo primero que hace cada acción del panel. `persona`: para quién se dibujó la pantalla desde la que se guarda
 * (`PantallaDeLaPersona`). Si la sesión ya es de otra empresa o de otra persona no se guarda: devuelve el rechazo, y `null` si puede
 * seguir. Lo que dice el navegador solo sirve para rechazar: la empresa sale de la sesión. Después de un rechazo no se relee la
 * pantalla: se dibujaría la de la otra empresa y se perdería lo escrito.
 */
export async function exigirPersona(persona: string): Promise<{ error: string; recargar: true } | null> {
  return persona === (await leerPersona()) ? null : { error: OTRA_PERSONA, recargar: true };
}
