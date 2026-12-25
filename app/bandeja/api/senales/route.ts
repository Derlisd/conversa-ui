import { apiFetch } from "@/lib/api";
import { rechazarSiEsDeOtra } from "@/lib/bandeja/persona-servidor";
import { esUuid, reenviar } from "@/lib/copiloto-servidor";

/** `GET /bandeja/api/senales?conversaciones=<uuid,…>` (1 a 100) → `GET /bandeja/senales`. */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("conversaciones") ?? "").split(",");
  if (ids.length > 100 || !ids.every(esUuid)) return new Response(null, { status: 400 });
  return (await rechazarSiEsDeOtra(req)) ?? reenviar(() => apiFetch(`/bandeja/senales?conversaciones=${ids.join(",")}`));
}
