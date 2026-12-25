import "server-only";
import { esUuid } from "@/lib/copiloto-servidor";
import { leerSesion } from "@/lib/sesion";

/**
 * La pantalla puede ser de quien estaba antes: con la sesión de otra persona no se lee ni se manda nada. `null` si puede seguir. El
 * 401 de otra persona lleva una marca: con esa la pantalla se limpia, y con la sesión vencida conserva lo escrito.
 */
export async function rechazarSiEsDeOtra(req: Request): Promise<Response | null> {
  const headers = new Headers({ "Cache-Control": "no-store" });
  const sesion = await leerSesion();
  const persona = req.headers.get("x-bandeja-persona");
  if (sesion && (!persona || persona === sesion.usuarioId)) return null;
  if (sesion) headers.set("X-Bandeja-Otra-Persona", "1");
  return new Response(null, { status: 401, headers });
}

/** Lo que se mira antes de cualquier escritura con id: la marca que otro sitio no puede poner, el id y de quién es la pantalla. */
export async function rechazarEscritura(req: Request, id: string): Promise<Response | null> {
  if (req.headers.get("x-bandeja") !== "1") return new Response(null, { status: 403 });
  if (!esUuid(id)) return new Response(null, { status: 400 });
  return rechazarSiEsDeOtra(req);
}
