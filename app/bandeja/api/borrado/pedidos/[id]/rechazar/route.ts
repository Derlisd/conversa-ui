import { apiFetch } from "@/lib/api";
import { rechazarEscritura } from "@/lib/bandeja/persona-servidor";
import { esMotivo } from "@/lib/borrado";
import { cuerpoJson, reenviar } from "@/lib/copiloto-servidor";

/** `POST /bandeja/api/borrado/pedidos/:id/rechazar` + `X-Bandeja: 1` + `{ motivo }` (de la lista cerrada). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rechazo = await rechazarEscritura(req, id);
  if (rechazo) return rechazo;
  const { motivo } = await cuerpoJson(req);
  if (!esMotivo(motivo)) return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/mi-empresa/borrados/${id}/rechazar`, { method: "POST", body: JSON.stringify({ motivo }) }));
}
