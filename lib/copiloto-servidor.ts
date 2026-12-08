import "server-only";
import { ErrorApi, apiFetch } from "./api";
import { leerSesion } from "./sesion";

/** Un entero positivo que llega del navegador (query o cuerpo), o `null`. */
export function enteroPositivo(v: unknown): number | null {
  const n = typeof v === "string" && /^\d{1,12}$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** El cuerpo JSON de un POST como objeto, o `{}` si no es uno. */
export async function cuerpoJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const c: unknown = await req.json();
    return typeof c === "object" && c !== null && !Array.isArray(c) ? (c as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Reenvía a la API de Conecta con la sesión de la cookie y devuelve su JSON. Sin sesión: 401. Un error de la API conserva su status y,
 * del cuerpo, sólo el `codigo` (el resto puede traer detalles internos). Cualquier otro fallo: 502 sin detalle.
 */
export async function reenviar(llamar: () => Promise<unknown>): Promise<Response> {
  if (!(await leerSesion())) return new Response(null, { status: 401 });
  try {
    const r = await llamar();
    return r === undefined || r === null || r === "" ? new Response(null, { status: 204 }) : Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ErrorApi) {
      const codigo = typeof error.cuerpo === "object" && error.cuerpo !== null && "codigo" in error.cuerpo ? (error.cuerpo as { codigo: unknown }).codigo : undefined;
      return Response.json({ codigo: typeof codigo === "string" ? codigo : null }, { status: error.status >= 400 && error.status < 600 ? error.status : 502 });
    }
    return Response.json({ codigo: null }, { status: 502 });
  }
}

export { apiFetch };
