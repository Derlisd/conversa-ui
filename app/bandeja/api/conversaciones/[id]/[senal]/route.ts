import { apiFetch } from "@/lib/api";
import { rechazarSiEsDeOtra } from "@/lib/bandeja/persona-servidor";
import { cuerpoJson, esUuid, reenviar } from "@/lib/copiloto-servidor";

/** `POST /bandeja/api/conversaciones/:id/{viendo|escribiendo}` `{ activo? }` + `X-Bandeja: 1` → la misma ruta de la API. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; senal: string }> }) {
  const { id, senal } = await params;
  if (senal !== "viendo" && senal !== "escribiendo") return new Response(null, { status: 404 });
  // La misma marca que exige el reenvío de datos: otro sitio no puede ponerla (ver `datos/[...ruta]`).
  if (req.headers.get("x-bandeja") !== "1") return new Response(null, { status: 403 });
  if (!esUuid(id)) return new Response(null, { status: 400 });
  const rechazo = await rechazarSiEsDeOtra(req);
  if (rechazo) return rechazo;
  const { activo } = await cuerpoJson(req);
  if (activo !== undefined && typeof activo !== "boolean") return new Response(null, { status: 400 });
  return reenviar(() => apiFetch(`/bandeja/conversaciones/${id}/${senal}`, { method: "POST", body: JSON.stringify({ activo }) }));
}
