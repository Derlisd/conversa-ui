import { apiFetch } from "@/lib/api";
import { rechazarEscritura } from "@/lib/bandeja/persona-servidor";
import { reenviar } from "@/lib/copiloto-servidor";

/** `POST /bandeja/api/borradores/:usoId/aceptado` + `X-Bandeja: 1` → 204. La persona usó la sugerencia. */
export async function POST(req: Request, { params }: { params: Promise<{ usoId: string }> }) {
  const { usoId } = await params;
  return (await rechazarEscritura(req, usoId)) ?? reenviar(() => apiFetch(`/bandeja/borradores/${usoId}/aceptado`, { method: "POST" }));
}
