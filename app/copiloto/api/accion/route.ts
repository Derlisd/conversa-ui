import { apiFetch } from "@/lib/api";
import { cuerpoJson, esUuid, reenviar } from "@/lib/copiloto-servidor";

/** `POST /copiloto/api/accion` `{ uso_id }` → marca la sugerencia como copiada. Sólo `COPIADA`: Chatwoot no deja insertar en el cuadro de respuesta. */
export async function POST(req: Request) {
  const c = await cuerpoJson(req);
  if (!esUuid(c.uso_id)) return new Response(null, { status: 400 });
  const usoId = c.uso_id;
  return reenviar(() => apiFetch(`/copiloto/usos/${usoId}/accion`, { method: "POST", body: JSON.stringify({ accion: "COPIADA" }) }));
}
