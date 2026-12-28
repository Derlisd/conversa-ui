import { apiFetch } from "@/lib/api";
import { rechazarEscritura, rechazarSiEsDeOtra } from "@/lib/bandeja/persona-servidor";
import { cuerpoJson, esUuid, reenviar } from "@/lib/copiloto-servidor";

type Contexto = { params: Promise<{ contactoId: string }> };

/** `GET /bandeja/api/borrado/contactos/:id` → si sus datos se borraron y su pedido abierto. Solo ADMIN: lo juzga la API. */
export async function GET(req: Request, { params }: Contexto) {
  const { contactoId } = await params;
  if (!esUuid(contactoId)) return new Response(null, { status: 400 });
  return (await rechazarSiEsDeOtra(req)) ?? reenviar(() => apiFetch(`/mi-empresa/contactos/${contactoId}/borrado`));
}

/** `POST` + `X-Bandeja: 1` + `{ confirmacion: "BORRAR" }`: borra sus datos (y resuelve el pedido pendiente, si había). */
export async function POST(req: Request, { params }: Contexto) {
  const { contactoId } = await params;
  const rechazo = await rechazarEscritura(req, contactoId);
  if (rechazo) return rechazo;
  if ((await cuerpoJson(req)).confirmacion !== "BORRAR") return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/mi-empresa/contactos/${contactoId}/borrado`, { method: "POST", body: JSON.stringify({ confirmacion: "BORRAR" }) }));
}
