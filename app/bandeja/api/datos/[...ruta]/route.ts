import { apiFetch, ErrorApi } from "@/lib/api";
import { ARCHIVO_DEMASIADO_GRANDE, CAMPOS_DE_ERROR } from "@/lib/bandeja/errores";
import { leerSesion } from "@/lib/sesion";

/**
 * `/bandeja/api/datos/<x>` → `/bandeja/<x>` de la API, con la sesión de la cookie. Solo lo que está en la lista, exacto por método y
 * ruta: cualquier otra cosa es 404 sin llamar. Protección contra pedidos de otro sitio: la cookie es `SameSite=Lax` y, además, todo lo
 * que escribe exige `X-Bandeja: 1` (un subdominio hermano sí manda la cookie, pero no puede poner la cabecera sin CORS).
 */
const ID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const CONV = `conversaciones/${ID}`;

const exacta = (...rutas: string[]) => new RegExp(`^(?:${rutas.join("|")})$`);
const PERMITIDAS: Record<string, RegExp> = {
  GET: exacta("conversaciones", "contadores", CONV, `${CONV}/(?:hilo|panel|plantillas)`, "vistas", "respuestas", "etiquetas", "resultados", "personas", "equipos", "presencia", "canales"),
  POST: exacta(
    `${CONV}/(?:tomar|asignar|devolver-al-bot|reabrir|posponer|resolver|mensajes|adjuntos|plantilla|notas|leida)`,
    `${CONV}/respuestas/${ID}/aplicar`,
    `${CONV}/seguimientos/${ID}/cancelar`,
    `mensajes/${ID}/reintentar`,
    "masivo",
    "vistas",
  ),
  PUT: exacta(`${CONV}/etiquetas`, "presencia"),
  PATCH: exacta(`vistas/${ID}`),
  DELETE: exacta(`${CONV}/posponer`, `vistas/${ID}`),
};

const PREFIJO = "/bandeja/api/datos/";
/** El mismo tope que `proxyClientMaxBodySize` (next.config.ts): más que eso llegaría cortado. */
const CUERPO_MAXIMO = 17 * 1024 * 1024;
const SIN_CACHE = { "Cache-Control": "no-store" };

const vacia = (status: number) => new Response(null, { status, headers: SIN_CACHE });
const json = (status: number, cuerpo: unknown) => Response.json(cuerpo, { status, headers: SIN_CACHE });

/** De un error de la API salen solo los campos del contrato, y solo valores simples: el resto puede traer detalles internos. */
function respuestaDeError(error: ErrorApi): Response {
  const status = error.status >= 400 && error.status < 600 ? error.status : 502;
  const origen = (typeof error.cuerpo === "object" && error.cuerpo !== null ? error.cuerpo : {}) as Record<string, unknown>;
  const cuerpo: Record<string, unknown> = { codigo: typeof origen.codigo === "string" ? origen.codigo : null };
  for (const campo of CAMPOS_DE_ERROR) {
    const v = origen[campo];
    if (v === null || ["string", "number", "boolean"].includes(typeof v)) cuerpo[campo] = v;
  }
  const { message } = origen;
  if (status === 413 && cuerpo.codigo === null) cuerpo.message = ARCHIVO_DEMASIADO_GRANDE;
  else if (typeof message === "string") cuerpo.message = message;
  else if (Array.isArray(message)) cuerpo.message = message.filter((m) => typeof m === "string").join(" ");
  return json(status, cuerpo);
}

async function manejar(req: Request): Promise<Response> {
  if (!(await leerSesion())) return vacia(401);

  // Se compara el `pathname` ya normalizado y sin decodificar: con `%` o segmentos de más no calza con nada.
  const { pathname, search } = new URL(req.url);
  const ruta = pathname.startsWith(PREFIJO) ? pathname.slice(PREFIJO.length) : "";
  if (!PERMITIDAS[req.method]?.test(ruta)) return vacia(404);

  let body: string | FormData | undefined;
  if (req.method !== "GET") {
    if (req.headers.get("x-bandeja") !== "1") return vacia(403);
    if (Number(req.headers.get("content-length")) > CUERPO_MAXIMO) return json(413, { codigo: null, message: ARCHIVO_DEMASIADO_GRANDE });
    try {
      body = req.headers.get("content-type")?.startsWith("multipart/form-data") ? await req.formData() : (await req.text()) || undefined;
    } catch {
      return vacia(400);
    }
  }

  try {
    const r = await apiFetch<unknown>(`/bandeja/${ruta}${search}`, { method: req.method, body });
    return r === undefined ? vacia(204) : json(200, r);
  } catch (error) {
    return error instanceof ErrorApi ? respuestaDeError(error) : json(502, { codigo: null });
  }
}

export { manejar as DELETE, manejar as GET, manejar as PATCH, manejar as POST, manejar as PUT };
