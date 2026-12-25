/** El único camino del navegador a los datos de la bandeja: el reenvío de `app/bandeja/api/datos`. */
import { CAMPOS_DE_ERROR, ErrorBandeja, type ExtraDeError } from "./errores";
import { sincronizarReloj } from "./reloj";

export type OpcionesPedido = {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cuerpo?: unknown | FormData;
  consulta?: URLSearchParams;
  signal?: AbortSignal;
};

const esAborto = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";

async function errorDe(r: Response): Promise<ErrorBandeja> {
  const cuerpo = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const extra = Object.fromEntries(CAMPOS_DE_ERROR.filter((c) => c in cuerpo).map((c) => [c, cuerpo[c]])) as ExtraDeError;
  return new ErrorBandeja(r.status, typeof cuerpo.codigo === "string" ? cuerpo.codigo : null, typeof cuerpo.message === "string" ? cuerpo.message : "", extra);
}

export async function pedir<T>(ruta: string, o: OpcionesPedido = {}): Promise<T> {
  const { metodo = "GET", cuerpo, consulta, signal } = o;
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
    const r = await fetch(`/bandeja/api/datos/${ruta}${query ? `?${query}` : ""}`, { method: metodo, headers, body, signal, cache: "no-store" });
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

/** «Estoy viendo» / «estoy escribiendo». Si se pierde no pasa nada: vence sola y se vuelve a mandar. */
export async function avisarSenal(conversacionId: string, senal: "viendo" | "escribiendo", activo?: boolean): Promise<void> {
  const headers = { "Content-Type": "application/json", "X-Bandeja": "1" };
  await fetch(`/bandeja/api/conversaciones/${conversacionId}/${senal}`, { method: "POST", headers, body: JSON.stringify({ activo }), keepalive: true }).catch(() => undefined);
}
