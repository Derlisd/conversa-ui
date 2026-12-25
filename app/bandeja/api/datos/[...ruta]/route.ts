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
    `${CONV}/envios/${ID}/comprobar`,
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
  const r = json(status, cuerpo);
  if (error.reintentarEn) r.headers.set("Retry-After", error.reintentarEn);
  return r;
}

/** El cuerpo entero, o `null` si pasa del tope: se mide mientras se lee, porque `Content-Length` puede no venir. */
async function leerConTope(req: Request): Promise<Buffer<ArrayBuffer> | null> {
  if (Number(req.headers.get("content-length")) > CUERPO_MAXIMO) return null;
  const partes: Uint8Array[] = [];
  let total = 0;
  const lector = req.body?.getReader();
  for (let leido = await lector?.read(); leido && !leido.done; leido = await lector?.read()) {
    total += leido.value.byteLength;
    if (total > CUERPO_MAXIMO) {
      await lector?.cancel();
      return null;
    }
    partes.push(leido.value);
  }
  return Buffer.concat(partes);
}

async function manejar(req: Request): Promise<Response> {
  const sesion = await leerSesion();
  // La pantalla puede ser de quien estaba antes: con la sesión de otra persona no se lee ni se manda nada.
  const persona = req.headers.get("x-bandeja-persona");
  if (!sesion || (persona && persona !== sesion.usuarioId)) return vacia(401);

  // Se compara el `pathname` ya normalizado y sin decodificar: con `%` o segmentos de más no calza con nada.
  const { pathname, search } = new URL(req.url);
  const ruta = pathname.startsWith(PREFIJO) ? pathname.slice(PREFIJO.length) : "";
  if (!PERMITIDAS[req.method]?.test(ruta)) return vacia(404);

  let body: string | FormData | undefined;
  if (req.method !== "GET") {
    if (req.headers.get("x-bandeja") !== "1") return vacia(403);
    try {
      const bytes = await leerConTope(req);
      if (!bytes) return json(413, { codigo: null, message: ARCHIVO_DEMASIADO_GRANDE });
      const tipo = req.headers.get("content-type");
      body = tipo?.startsWith("multipart/form-data") ? await new Response(bytes, { headers: { "content-type": tipo } }).formData() : bytes.toString() || undefined;
    } catch {
      return vacia(400);
    }
  }

  try {
    // Solo las lecturas se cortan si el navegador las abandona: una escritura a medias es peor que una de más.
    const signal = req.method === "GET" ? req.signal : undefined;
    const r = await apiFetch<unknown>(`/bandeja/${ruta}${search}`, { method: req.method, body, signal });
    return r === undefined || r === "" ? vacia(204) : json(200, r);
  } catch (error) {
    if (error instanceof ErrorApi) return respuestaDeError(error);
    // `apiFetch` lanza un `Error` común si la sesión venció entre la comprobación y el pedido.
    if (!(await leerSesion())) return vacia(401);
    if (!req.signal.aborted) console.error("bandeja: no se pudo llamar a la API:", error instanceof Error ? error.message : "error desconocido");
    return json(502, { codigo: null });
  }
}

export { manejar as DELETE, manejar as GET, manejar as PATCH, manejar as POST, manejar as PUT };
