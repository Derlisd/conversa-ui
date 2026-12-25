import { apiFetch } from "@/lib/api";
import { rechazarEscritura } from "@/lib/bandeja/persona-servidor";
import { cuerpoJson, reenviar } from "@/lib/copiloto-servidor";

const INDICACION_MAXIMA = 300;

/** `POST /bandeja/api/conversaciones/:id/borrador` `{ automatico?, indicacion? }` + `X-Bandeja: 1` → `{ borrador, motivo }`. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rechazo = await rechazarEscritura(req, id);
  if (rechazo) return rechazo;
  const { automatico, indicacion } = await cuerpoJson(req);
  if (automatico !== undefined && typeof automatico !== "boolean") return new Response(null, { status: 400 });
  if (indicacion !== undefined && (typeof indicacion !== "string" || indicacion.length > INDICACION_MAXIMA)) return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/bandeja/conversaciones/${id}/borrador`, { method: "POST", body: JSON.stringify({ automatico, indicacion }) }));
}
