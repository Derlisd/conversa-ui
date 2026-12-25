import { apiFetch } from "@/lib/api";
import { rechazarEscritura } from "@/lib/bandeja/persona-servidor";
import { reenviar } from "@/lib/copiloto-servidor";

/** `POST /bandeja/api/conversaciones/:id/brief` + `X-Bandeja: 1` → `{ brief }`. Pide el resumen si hace falta: sin cuerpo. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (await rechazarEscritura(req, id)) ?? reenviar(() => apiFetch(`/bandeja/conversaciones/${id}/brief`, { method: "POST" }));
}
