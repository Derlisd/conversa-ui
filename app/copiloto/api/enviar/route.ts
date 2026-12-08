import { apiFetch } from "@/lib/api";
import { cuerpoJson, enteroPositivo, esUuid, reenviar } from "@/lib/copiloto-servidor";

/** `POST /copiloto/api/enviar` `{ cuenta, cw_id, agente, uso_id, texto }` → `POST /copiloto/conversaciones/:cw_id/enviar`. */
export async function POST(req: Request) {
  const c = await cuerpoJson(req);
  const cuenta = enteroPositivo(c.cuenta);
  const cwId = enteroPositivo(c.cw_id);
  const agente = enteroPositivo(c.agente);
  const texto = typeof c.texto === "string" ? c.texto.trim() : "";
  if (!cuenta || !cwId || !agente || !esUuid(c.uso_id) || !texto || texto.length > 4096) return new Response(null, { status: 400 });
  const usoId = c.uso_id;
  return reenviar(() => apiFetch(`/copiloto/conversaciones/${cwId}/enviar`, { method: "POST", body: JSON.stringify({ cuenta, agente, uso_id: usoId, texto }) }));
}
