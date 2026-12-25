/**
 * Junta los pedidos de recarga que llegan seguidos (una acción masiva, un corte) en una sola vuelta, sin perder nunca el último. Lo
 * que falla por un rato (sin red, 429, 5xx) se vuelve a pedir solo, cada vez más espaciado: nadie va a mandar otro evento por eso.
 */
import { ErrorBandeja } from "./errores";

/** Las partes que no se pudieron traer, cada una con su error. */
export type Fallas<P> = readonly (readonly [P, unknown])[];

export type Recargas<P> = {
  pedir(...partes: P[]): void;
  /** Algo que se pidió por afuera no se pudo traer. */
  fallo(parte: P, error: unknown): void;
  /** Viene fallando y todavía no toca insistir: hay que pedirla acá, no por afuera. */
  enEspera(parte: P): boolean;
  /** Se trajo bien por afuera: lo de esa ruta ya no espera. */
  anduvo(ruta: unknown): void;
  /** Lo de esa ruta no hace más falta. */
  olvidar(ruta: unknown): void;
  /** Volvió la conexión: lo que esperaba por las dudas puede salir ya (lo que pidió esperar la API, no). */
  reanudar(): void;
  parar(): void;
};

type Tiempos = {
  /** Se espera a que pasen estos ms sin pedidos… */
  quieto: number;
  /** …pero no más que estos desde el primero. */
  maximo: number;
  /** Lo mínimo entre el comienzo de una recarga y el de la siguiente. */
  pausa?: () => number;
};

type Opciones<P> = Tiempos & {
  /** Las partes que salen de la misma ruta de la API esperan juntas. */
  ruta?: (parte: P) => unknown;
};

const ESPERA_MS = 2_000;
const ESPERA_MAXIMA_MS = 30_000;

/** Un 401, 403 o 404 no se arregla insistiendo, y los demás 4xx piden otra cosa. */
const pasajero = (e: unknown): e is ErrorBandeja => e instanceof ErrorBandeja && (e.status === 0 || e.status === 429 || e.status >= 500);

/** `hacer` nunca corre dos veces a la vez: lo que se pide mientras tanto se hace al terminar. */
export function agruparRecargas<P>(hacer: (partes: ReadonlySet<P>) => Promise<Fallas<P>>, { quieto, maximo, pausa, ruta = (p) => p }: Opciones<P>): Recargas<P> {
  /** Desde cuándo se pide cada una. */
  const pendientes = new Map<P, number>();
  /** Las rutas que vienen fallando: cuántas veces seguidas y hasta cuándo no se insiste. */
  const esperas = new Map<unknown, { veces: number; noAntesDe: number; pedidaPorLaApi: number }>();
  let ultimo = 0;
  let empezo = -Infinity;
  let corriendo = false;
  let turno: ReturnType<typeof setTimeout> | undefined;

  const noAntesDe = (p: P) => esperas.get(ruta(p))?.noAntesDe ?? 0;

  function programar() {
    clearTimeout(turno);
    if (corriendo || !pendientes.size) return;
    const primera = Math.min(...[...pendientes].map(([p, desde]) => Math.max(Math.min(ultimo + quieto, desde + maximo), noAntesDe(p))));
    turno = setTimeout(() => void correr(), Math.max(0, Math.max(primera, empezo + (pausa?.() ?? 0)) - Date.now()));
  }

  async function correr() {
    const ahora = Date.now();
    const partes = new Set([...pendientes.keys()].filter((p) => noAntesDe(p) <= ahora));
    partes.forEach((p) => pendientes.delete(p));
    corriendo = true;
    empezo = ahora;
    let fallas: Fallas<P> = [];
    try {
      fallas = await hacer(partes);
    } catch {
      // Cada parte muestra su propio error.
    }
    corriendo = false;
    const malas = new Set(fallas.map(([p]) => p));
    for (const p of partes) if (!malas.has(p)) esperas.delete(ruta(p));
    for (const [p, error] of fallas) anotarFallo(p, error);
    programar();
  }

  function anotarFallo(p: P, error: unknown) {
    if (!pasajero(error)) return;
    const ahora = Date.now();
    if (!pendientes.has(p)) pendientes.set(p, ahora);
    const previa = esperas.get(ruta(p));
    // Dos de la misma ruta en la misma vuelta son un solo tropiezo.
    if (previa && previa.noAntesDe > ahora) return;
    const veces = (previa?.veces ?? 0) + 1;
    // Al azar: si la API se cayó para todos, no vuelven todos juntos.
    const espera = Math.min(ESPERA_MAXIMA_MS, ESPERA_MS * 2 ** (veces - 1)) * (0.8 + 0.4 * Math.random());
    const pedidaPorLaApi = ahora + error.esperaMs;
    esperas.set(ruta(p), { veces, noAntesDe: Math.max(ahora + espera, pedidaPorLaApi), pedidaPorLaApi });
  }

  return {
    pedir(...partes) {
      ultimo = Date.now();
      for (const p of partes) if (!pendientes.has(p)) pendientes.set(p, ultimo);
      programar();
    },
    fallo(parte, error) {
      anotarFallo(parte, error);
      programar();
    },
    enEspera: (parte) => noAntesDe(parte) > Date.now(),
    anduvo(r) {
      if (esperas.delete(r)) programar();
    },
    olvidar(r) {
      esperas.delete(r);
      for (const p of pendientes.keys()) if (ruta(p) === r) pendientes.delete(p);
      programar();
    },
    reanudar() {
      for (const e of esperas.values()) e.noAntesDe = e.pedidaPorLaApi;
      programar();
    },
    parar() {
      clearTimeout(turno);
      pendientes.clear();
      esperas.clear();
    },
  };
}
