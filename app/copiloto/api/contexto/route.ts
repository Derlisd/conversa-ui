import { apiFetch } from "@/lib/api";
import { enteroPositivo, reenviar } from "@/lib/copiloto-servidor";

/** `GET /copiloto/api/contexto?cuenta=&cw_id=&agente=` → `GET /copiloto/conversaciones/:cw_id/contexto`. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const cuenta = enteroPositivo(q.get("cuenta"));
  const cwId = enteroPositivo(q.get("cw_id"));
  const agente = enteroPositivo(q.get("agente"));
  if (!cuenta || !cwId || !agente) return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/copiloto/conversaciones/${cwId}/contexto?cuenta=${cuenta}&agente=${agente}`));
}
