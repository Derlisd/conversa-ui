/** El único camino del navegador a los datos de la bandeja: las rutas de `app/bandeja/api` (casi todo, por el reenvío de `datos`). */
import { CAMPOS_DE_ERROR, ErrorBandeja, type ExtraDeError } from "./errores";
import { avisarModo } from "./modo";
import { fetchDeLaPersona } from "./persona";
import { anotarPropias } from "./propias";
import { sincronizarReloj } from "./reloj";

export type OpcionesPedido = {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cuerpo?: unknown | FormData;
  consulta?: URLSearchParams;
  signal?: AbortSignal;
  /** Tiene su propia ruta en `app/bandeja/api`, fuera del reenvío general. */
  propia?: boolean;
};

const esAborto = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";

/** Tope a lo que pida `Retry-After`: un valor absurdo no puede dejar la pantalla sin recargar para siempre. */
const RETRY_AFTER_MAXIMO_MS = 300_000;

/** `Retry-After` viene en segundos o como fecha. */
function esperaDe(r: Response): number {
  const valor = r.headers.get("retry-after");
  if (!valor) return 0;
  const ms = /^\d+$/.test(valor.trim()) ? Number(valor) * 1000 : Date.parse(valor) - Date.now();
  return ms > 0 ? Math.min(ms, RETRY_AFTER_MAXIMO_MS) : 0;
}

async function errorDe(r: Response): Promise<ErrorBandeja> {
  const cuerpo = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const extra = Object.fromEntries(CAMPOS_DE_ERROR.filter((c) => c in cuerpo).map((c) => [c, cuerpo[c]])) as ExtraDeError;
  const codigo = typeof cuerpo.codigo === "string" ? cuerpo.codigo : null;
  avisarModo(codigo);
  return new ErrorBandeja(r.status, codigo, typeof cuerpo.message === "string" ? cuerpo.message : "", extra, esperaDe(r));
}

export async function pedir<T>(ruta: string, o: OpcionesPedido = {}): Promise<T> {
  const { metodo = "GET", cuerpo, consulta, signal, propia } = o;
  if (metodo !== "GET") anotarPropias(ruta, cuerpo);
  const headers = new Headers();
  // La marca que exige el reenvío: otro sitio no puede ponerla sin un permiso CORS que no existe.
  if (metodo !== "GET") headers.set("X-Bandeja", "1");
  let body: BodyInit | undefined;
  if (cuerpo instanceof FormData) body = cuerpo;
  else if (cuerpo !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(cuerpo);
  }
  const query = consulta?.toString();
  const pedido = Date.now();
  try {
    const r = await fetchDeLaPersona(`/bandeja/api/${propia ? "" : "datos/"}${ruta}${query ? `?${query}` : ""}`, { method: metodo, headers, body, signal, cache: "no-store" });
    sincronizarReloj(r.headers.get("date"), pedido, Date.now());
    // Una redirección o un 200 que no es JSON es la pantalla de entrar: la sesión venció.
    if (r.redirected) throw new ErrorBandeja(401, null, "");
    if (!r.ok) throw await errorDe(r);
    if (r.status === 204) return undefined as T;
    if (!r.headers.get("content-type")?.includes("application/json")) throw new ErrorBandeja(401, null, "");
    return (await r.json()) as T;
  } catch (error) {
    if (error instanceof ErrorBandeja || esAborto(error) || signal?.aborted) throw error;
    throw new ErrorBandeja(0, null, "");
  }
}
