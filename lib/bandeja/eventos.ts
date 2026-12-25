/**
 * Conexión del navegador a `/bandeja/api/eventos` (SSE) con `fetch` y lector de flujo, no `EventSource`: hay que ver el 401,
 * controlar la espera entre intentos y detectar conexiones muertas. Sin React ni `server-only`.
 */

import { comprobarPersona, fetchDeLaPersona } from "./persona";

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
/** Tope a lo que pida `Retry-After`: un valor absurdo no puede dejar la pantalla sin eventos para siempre. */
const RETRY_AFTER_MAXIMO_S = 300;
/** Tras el cierre previsto de la API se vuelve sin decir nada; si tarda más que esto, se avisa. */
const GRACIA_MS = 5_000;

/** Un error de la pantalla no puede cortar el flujo. Devuelve si el manejador terminó bien. */
function avisar(f: () => void): boolean {
  try {
    f();
    return true;
  } catch (error) {
    console.error("bandeja: falló un manejador de eventos", error instanceof Error ? error.name : typeof error);
    return false;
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
  const pedir = o.fetch ?? fetchDeLaPersona;
  const azar = o.azar ?? Math.random;

  let cerrado = false;
  let cursor: string | undefined;
  /** Pudo perderse algo: al quedar conectado hay que recargar. */
  let porRecargar = true;
  /** Esta conexión ya recibió su `listo` (o el `recargar` que va en su lugar). */
  let abierta = false;
  let reiniciada = false;
  let intentos = 0;
  let estado: EstadoConexion | undefined;
  let control: AbortController | undefined;
  let silencio: ReturnType<typeof setTimeout> | undefined;
  let reintento: ReturnType<typeof setTimeout> | undefined;
  let gracia: ReturnType<typeof setTimeout> | undefined;
  let ultimoByte = Date.now();
  /** Hasta cuándo pidió esperar la API (`Retry-After`): volver a la pestaña no lo saltea. */
  let noAntesDe = 0;
  let sinEspera = false;

  const pasarA = (nuevo: EstadoConexion) => {
    if (nuevo === estado) return;
    estado = nuevo;
    avisar(() => o.onEstado?.(nuevo));
  };

  const reintentar = () => {
    clearTimeout(reintento);
    reintento = undefined;
    void conectar();
  };

  /** Volvió la red o la pestaña: no esperar el turno ni los 45 s de silencio (tras una suspensión los temporizadores van atrasados). */
  const despertar = () => {
    if (cerrado || Date.now() < noAntesDe || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
    if (reintento !== undefined) reintentar();
    else if (Date.now() - ultimoByte >= SILENCIO_MS) {
      sinEspera = true;
      control?.abort();
    }
  };

  const desconectar = () => {
    cerrado = true;
    if (typeof window !== "undefined") window.removeEventListener("online", despertar);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", despertar);
    clearTimeout(silencio);
    clearTimeout(reintento);
    clearTimeout(gracia);
    control?.abort();
  };

  /** Estado sin vuelta atrás: no se reintenta más. */
  const terminar = (final: EstadoConexion) => {
    desconectar();
    pasarA(final);
  };

  const vigilar = (c: AbortController) => {
    ultimoByte = Date.now();
    clearTimeout(silencio);
    silencio = setTimeout(() => c.abort(), SILENCIO_MS);
  };

  const procesar = (trama: string) => {
    const { evento, id, datos } = leerTrama(trama);
    if (evento === "reemplazada") return terminar("reemplazada");
    if (evento === "reiniciar") {
      // Los números empezaron de nuevo: el cursor no sirve, y lo de antes no se puede reanudar.
      cursor = undefined;
      reiniciada = true;
      control?.abort();
      return;
    }
    if (id) cursor = id;
    if (evento === "listo" || evento === "recargar") {
      // La API manda uno al abrir y, al reanudar con `desde`, después de lo perdido: la conexión sirve.
      intentos = 0;
      abierta = true;
      const toca = porRecargar || evento === "recargar";
      porRecargar = false;
      if (toca) avisar(o.onRecargar);
    } else if (evento === "bandeja") {
      void comprobarPersona();
      const e = leerEvento(datos);
      // El cursor ya avanzó: un evento que la pantalla no pudo aplicar solo se recupera recargando.
      if (e && !avisar(() => o.onEvento(e))) avisar(o.onRecargar);
    }
  };

  const conectar = async () => {
    const c = new AbortController();
    control = c;
    abierta = false;
    reiniciada = false;
    if (!cursor) porRecargar = true;
    vigilar(c);
    let pedidoPorLaApi = 0;
    /** La API cerró ella, y bien: lo hace cada 4 o 5 minutos para revalidar la sesión. */
    let previsto = false;
    try {
      const r = await pedir(cursor ? `${RUTA}?desde=${encodeURIComponent(cursor)}` : RUTA, { signal: c.signal, cache: "no-store" });
      if (cerrado) return;
      if (r.status === 401) return terminar("sin_sesion");
      if (r.status === 403) return terminar("sin_acceso");
      if (r.ok && r.body) {
        clearTimeout(gracia);
        pasarA("conectado");
        const lector = r.body.getReader();
        const texto = new TextDecoder();
        let pendiente = "";
        while (!cerrado) {
          const { done, value } = await lector.read();
          if (done) previsto = abierta;
          if (done || cerrado) break;
          vigilar(c);
          const tramas = (pendiente + texto.decode(value, { stream: true })).split(/\r?\n\r?\n/);
          pendiente = tramas.pop() ?? "";
          for (const trama of tramas) {
            if (cerrado || reiniciada) break;
            procesar(trama);
          }
        }
      } else {
        const segundos = Number(r.headers.get("retry-after"));
        if (segundos > 0) pedidoPorLaApi = Math.min(segundos, RETRY_AFTER_MAXIMO_S) * 1000;
        await r.body?.cancel();
      }
    } catch {
      // Red caída, flujo cortado o abortado por silencio: se reintenta abajo.
    }
    if (cerrado) return;
    clearTimeout(silencio);
    c.abort();
    clearTimeout(gracia);
    if (previsto || reiniciada) gracia = setTimeout(() => pasarA("reconectando"), GRACIA_MS);
    else {
      // El corte también pudo llevarse lecturas en curso, que no se reanudan con el cursor.
      porRecargar = true;
      pasarA("reconectando");
    }
    const base = Math.min(ESPERA_MAXIMA_S, 2 ** intentos++) * 1000;
    // `reiniciar` les llega a todos en el mismo instante: vuelven repartidos.
    const espera = reiniciada ? 500 + 2500 * azar() : base * (0.8 + 0.4 * azar());
    noAntesDe = Date.now() + pedidoPorLaApi;
    if (sinEspera) {
      sinEspera = false;
      reintentar();
    } else {
      reintento = setTimeout(reintentar, Math.max(pedidoPorLaApi, Math.round(espera)));
    }
  };

  if (typeof window !== "undefined") window.addEventListener("online", despertar);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", despertar);
  pasarA("conectando");
  void conectar();
  return desconectar;
}
