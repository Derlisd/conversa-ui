import { apiFetch } from "@/lib/api";
import { rechazarEscritura } from "@/lib/bandeja/persona-servidor";
import { cuerpoJson, esUuid, reenviar } from "@/lib/copiloto-servidor";

/** `POST /bandeja/api/borrado/pedidos/:id/confirmar` + `X-Bandeja: 1` + `{ confirmacion: "BORRAR" }`. 409 si ya lo resolvió otra persona. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) return new Response(null, { status: 400 });
  const rechazo = await rechazarEscritura(req, id);
  if (rechazo) return rechazo;
  if ((await cuerpoJson(req)).confirmacion !== "BORRAR") return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/mi-empresa/borrados/${id}/confirmar`, { method: "POST", body: JSON.stringify({ confirmacion: "BORRAR" }) }));
}
