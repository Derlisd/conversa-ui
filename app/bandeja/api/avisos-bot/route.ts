import { apiFetch } from "@/lib/api";
import { avisosDe } from "@/lib/avisos-bot";
import { rechazarSiEsDeOtra } from "@/lib/bandeja/persona-servidor";

/** Lo que dejó de funcionar del bot, para el panel y la bandeja abiertos. Ante cualquier falla (o sin ser ADMIN), 204: la pantalla queda como está. */
export async function GET(req: Request): Promise<Response> {
  const rechazo = await rechazarSiEsDeOtra(req);
  if (rechazo) return rechazo;
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json({ avisos: avisosDe(await apiFetch<unknown>("/panel/bot/avisos/activos", { signal: req.signal })) }, { headers });
  } catch {
    return new Response(null, { status: 204, headers });
  }
}
