import { apiStream } from "@/lib/api";
import { rechazarSiEsDeOtra } from "@/lib/bandeja/persona-servidor";

/** `<época>.<seq>.<firma del alcance>`: lo único que se deja pasar a la API. */
const CURSOR = /^[a-z0-9]{8}\.\d{1,15}\.[0-9a-f]{8}$/;
/** Un cursor que no se entiende no se descarta (la pantalla quedaría sin enterarse de lo perdido): `x` hace que la API pida recargar. */
const consulta = (desde: string | null) => (desde === null ? "" : `?desde=${CURSOR.test(desde) ? desde : "x"}`);
const vacia = (status: number, headers?: HeadersInit) => new Response(null, { status, headers });

/** `GET /bandeja/api/eventos?desde=` → `GET /bandeja/eventos`: retransmite el flujo SSE de la API sin acumularlo. */
export async function GET(req: Request) {
  const rechazo = await rechazarSiEsDeOtra(req);
  if (rechazo) return rechazo;
  const desde = new URL(req.url).searchParams.get("desde");
  try {
    const r = await apiStream(`/bandeja/eventos${consulta(desde)}`, { signal: req.signal });
    if (!r) return vacia(401);
    if (!r.ok || !r.body) {
      // El cuerpo de un error puede traer detalles internos: no se reenvía.
      await r.body?.cancel();
      const espera = r.headers.get("retry-after");
      return vacia(r.status >= 400 && r.status < 600 ? r.status : 502, espera ? { "Retry-After": espera } : undefined);
    }
    return new Response(r.body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        // `no-transform` evita que la compresión de Next acumule tramas; `X-Accel-Buffering` hace lo mismo con nginx.
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return vacia(502);
  }
}
