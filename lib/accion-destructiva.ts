import "server-only";
import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "./api";
import type { EstadoAccion } from "./formulario";
import { irASinAccesoSi403 } from "./panel";

/**
 * El `DELETE` de una Server Action destructiva del panel (quitar un host o un webhook, revocar una llave), con UNA sola forma de
 * decir cómo salió. Antes las tres dejaban escapar cualquier error y la persona veía la pantalla cruda de Next; ahora cada
 * resultado tiene su lugar:
 *   - 403 -> `/sin-acceso` (el ADMIN al que le bajaron el rol con la sesión viva), como los lectores de `lib/panel.ts`;
 *   - 404 -> no es un error: ya no estaba, la lista se relee y se dice;
 *   - 429 -> se dice, con su texto;
 *   - 409 -> si quien llama da un texto de `conflicto`, se dice ESE y la lista se relee: es un "no se puede, y no se va a
 *     poder", y mandar a "probá de nuevo" sería mentir. Pasa cuando la página estaba vieja (el operador dio de baja un
 *     webhook después de que se dibujó la lista, deuda 30): al releer, la ficha aparece como es ahora y el botón se va.
 *     Sin texto de `conflicto`, un 409 cae en "lo demás";
 *   - lo demás (500, red caída, 401) -> un texto propio, **nunca** el mensaje del error ni el cuerpo de la API.
 * Devuelve el estado que `ConfirmarAccion` muestra en la ficha.
 */
export async function borrarDelPanel(opciones: {
  ruta: string;
  revalidar: string;
  hecho: string;
  yaNoEstaba: string;
  fallo: string;
  conflicto?: string;
}): Promise<EstadoAccion> {
  let resultado = opciones.hecho;
  try {
    await apiFetch(opciones.ruta, { method: "DELETE" });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 404) resultado = opciones.yaNoEstaba;
    else if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    else if (error instanceof ErrorApi && error.status === 409 && opciones.conflicto) {
      revalidatePath(opciones.revalidar);
      return { error: opciones.conflicto };
    } else return { error: opciones.fallo };
  }
  revalidatePath(opciones.revalidar);
  return { hecho: resultado };
}
