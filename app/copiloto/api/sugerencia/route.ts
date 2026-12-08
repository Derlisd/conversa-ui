import { apiFetch } from "@/lib/api";
import { cuerpoJson, enteroPositivo, reenviar } from "@/lib/copiloto-servidor";

/** `POST /copiloto/api/sugerencia` `{ cuenta, cw_id, agente, indicacion? }` → `POST /copiloto/conversaciones/:cw_id/sugerencia`. */
export async function POST(req: Request) {
  const c = await cuerpoJson(req);
  const cuenta = enteroPositivo(c.cuenta);
  const cwId = enteroPositivo(c.cw_id);
  const agente = enteroPositivo(c.agente);
  if (!cuenta || !cwId || !agente) return new Response(null, { status: 400 });
  const indicacion = typeof c.indicacion === "string" && c.indicacion.trim() ? c.indicacion.trim().slice(0, 300) : undefined;
  return reenviar(() => apiFetch(`/copiloto/conversaciones/${cwId}/sugerencia`, { method: "POST", body: JSON.stringify({ cuenta, agente, ...(indicacion ? { indicacion } : {}) }) }));
}
