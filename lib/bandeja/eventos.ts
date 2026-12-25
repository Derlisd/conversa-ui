/**
 * Conexión del navegador a `/bandeja/api/eventos` (SSE) con `fetch` y lector de flujo, no `EventSource`: hay que ver el 401,
 * controlar la espera entre intentos y detectar conexiones muertas. Sin React ni `server-only`.
 */

export type EventoCliente = { tipo: string; conversacionId: string; datos?: Record<string, unknown>; asignadoA?: string | null };
export type EstadoConexion = "conectando" | "conectado" | "reconectando" | "sin_sesion" | "sin_acceso" | "reemplazada";
export type OpcionesEventos = {
  onEvento(e: EventoCliente): void;
  onRecargar(): void;
  onEstado?(e: EstadoConexion): void;
  fetch?: typeof fetch;
  azar?: () => number;
};

const RUTA = "/bandeja/api/eventos";
/** La API manda `: ping` cada 15 s: tres perdidos seguidos es una conexión muerta. */
const SILENCIO_MS = 45_000;
const ESPERA_MAXIMA_S = 30;

/** Un error de la pantalla no puede cortar el flujo. */
function avisar(f: () => void) {
  try {
    f();
  } catch (error) {
    console.error("bandeja: falló un manejador de eventos", error instanceof Error ? error.name : typeof error);
  }
}

function leerTrama(trama: string): { evento: string; id?: string; datos: string } {
  let evento = "";
  let id: string | undefined;
  const datos: string[] = [];
  for (const linea of trama.split(/\r?\n/)) {
    const [, campo, valor] = /^([^:]*)(?:: ?(.*))?$/.exec(linea) ?? [];
    if (campo === "event") evento = valor ?? "";
    else if (campo === "id") id = valor;
    else if (campo === "data") datos.push(valor ?? "");
  }
  return { evento, id, datos: datos.join("\n") };
}

function leerEvento(datos: string): EventoCliente | null {
  try {
    const e = JSON.parse(datos) as EventoCliente | null;
    return typeof e?.tipo === "string" && typeof e.conversacionId === "string" ? e : null;
  } catch {
    return null;
  }
}

export function conectarEventos(o: OpcionesEventos): () => void {
  const pedir: typeof fetch = o.fetch ?? ((entrada, init) => fetch(entrada, init));
  const azar = o.azar ?? Math.random;

  let cerrado = false;
  let cursor: string | undefined;
  let huboListo = false;
  let intentos = 0;
  let estado: EstadoConexion | undefined;
  let control: AbortController | undefined;
  let silencio: ReturnType<typeof setTimeout> | undefined;
  let reintento: ReturnType<typeof setTimeout> | undefined;

  const pasarA = (nuevo: EstadoConexion) => {
    if (nuevo === estado) return;
    estado = nuevo;
    avisar(() => o.onEstado?.(nuevo));
  };

  const desconectar = () => {
    cerrado = true;
    clearTimeout(silencio);
    clearTimeout(reintento);
    control?.abort();
  };

  /** Estado sin vuelta atrás: no se reintenta más. */
  const terminar = (final: EstadoConexion) => {
    desconectar();
    pasarA(final);
  };

  const vigilar = (c: AbortController) => {
    clearTimeout(silencio);
    silencio = setTimeout(() => c.abort(), SILENCIO_MS);
  };

  const procesar = (trama: string) => {
    const { evento, id, datos } = leerTrama(trama);
    if (evento === "reemplazada") return terminar("reemplazada");
    // Cualquier otra trama (también el ping) muestra que la API responde: la espera vuelve a empezar. Al reanudar con `desde`
    // puede no llegar un `listo`, y sin esto la espera quedaría en el máximo para siempre.
    intentos = 0;
    if (id) cursor = id;
    if (evento === "listo") {
      if (!huboListo) avisar(o.onRecargar);
      huboListo = true;
    } else if (evento === "recargar") {
      avisar(o.onRecargar);
    } else if (evento === "bandeja") {
      const e = leerEvento(datos);
      if (e) avisar(() => o.onEvento(e));
    }
  };

  const conectar = async () => {
    const c = new AbortController();
    control = c;
    vigilar(c);
    try {
      const r = await pedir(cursor ? `${RUTA}?desde=${encodeURIComponent(cursor)}` : RUTA, { signal: c.signal, cache: "no-store" });
      if (cerrado) return;
      if (r.status === 401) return terminar("sin_sesion");
      if (r.status === 403) return terminar("sin_acceso");
      if (r.ok && r.body) {
        pasarA("conectado");
        const lector = r.body.getReader();
        const texto = new TextDecoder();
        let pendiente = "";
        while (!cerrado) {
          const { done, value } = await lector.read();
          if (done) break;
          vigilar(c);
          const tramas = (pendiente + texto.decode(value, { stream: true })).split(/\r?\n\r?\n/);
          pendiente = tramas.pop() ?? "";
          for (const trama of tramas) {
            if (cerrado) break;
            procesar(trama);
          }
        }
      } else {
        await r.body?.cancel();
      }
    } catch {
      // Red caída, flujo cortado o abortado por silencio: se reintenta abajo.
    }
    if (cerrado) return;
    clearTimeout(silencio);
    c.abort();
    pasarA("reconectando");
    const base = Math.min(ESPERA_MAXIMA_S, 2 ** intentos++) * 1000;
    reintento = setTimeout(() => void conectar(), Math.round(base * (0.8 + 0.4 * azar())));
  };

  pasarA("conectando");
  void conectar();
  return desconectar;
}
