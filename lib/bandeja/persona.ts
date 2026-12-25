/**
 * De quién es la pantalla. Lo que queda en memoria (borradores, avisos pendientes) sobrevive a salir y volver a entrar sin recargar
 * la página: con otra persona se olvida, y las preferencias guardadas en el navegador son de cada una. Todas las pestañas comparten
 * la sesión: si en una se sale o entra otra persona, las demás se vacían y empiezan de nuevo (si entró otra, lo confirma el servidor). La misma persona con otra empresa cuenta
 * como otra: `persona` es siempre `<empresa>:<usuario>`, armada en el servidor con la sesión (`personaDe`).
 */
import { useSyncExternalStore } from "react";
import { irA } from "./navegar";

/** De nadie: ninguna llave empieza así, y lo que termine tarde no se guarda. */
const NADIE = "-";
let actual: string | null = null;
const alCambiar = new Set<() => void>();
const oyentes = new Set<() => void>();

export const personaActual = (): string | null => actual;
/** Solo el usuario, sin la empresa: con eso empiezan las llaves de lo que se escribe. */
export const usuarioActual = (): string | null => actual && actual.slice(actual.lastIndexOf(":") + 1);

/** `f` olvida lo que ese módulo tenga de la persona anterior. */
export function olvidarConLaPersona(f: () => void): void {
  alCambiar.add(f);
}

/** Antes de dibujar nada de ella. */
export function usarPersona(persona: string): void {
  // En el servidor la memoria es de todos.
  if (typeof window === "undefined" || persona === actual) return;
  const otra = actual !== null;
  actual = persona;
  if (otra) alCambiar.forEach((f) => f());
}

/** La sesión ya no es de esta persona: no queda nada suyo a la vista ni en memoria, y la página se carga de nuevo. */
function dejarPantalla(destino: string) {
  if (actual === NADIE) return;
  actual = NADIE;
  alCambiar.forEach((f) => f());
  oyentes.forEach((f) => f());
  irA(destino);
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};
/** ¿Hay que dejar de mostrar todo? */
export const usePantallaDejada = (): boolean =>
  useSyncExternalStore(
    suscribir,
    () => actual === NADIE,
    () => false,
  );

type Aviso = { entro: string } | { salio: true };
const CANAL = "bandeja-persona";
const TOPE_COMPROBAR_MS = 10_000;
let canal: BroadcastChannel | null = null;

function anunciar(aviso: Aviso) {
  if (typeof BroadcastChannel === "undefined") return;
  // Por el propio, si hay: así no le llega a esta misma pestaña.
  const c = canal ?? new BroadcastChannel(CANAL);
  c.postMessage(aviso);
  if (c !== canal) c.close();
}
export const anunciarEntrada = (persona: string): void => anunciar({ entro: persona });

/** Desde que la bandeja está abierta: avisa de quién es, y se entera de lo que pasa en las otras pestañas. */
export function compartirPersona(persona: string): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const propio = new BroadcastChannel(CANAL);
  propio.onmessage = ({ data }: MessageEvent<Aviso>) => {
    if ("salio" in data) dejarPantalla("/entrar");
    else if (data.entro !== persona) {
      sospecha = true;
      void comprobarPersona();
    }
  };
  canal = propio;
  anunciarEntrada(persona);
  return () => {
    propio.close();
    if (canal === propio) canal = null;
    sospecha = false;
  };
}

/** Otra pestaña dijo ser de otra persona, y todavía no se sabe si es cierto. */
let sospecha = false;
let comprobando = false;

/**
 * El aviso de otra pestaña puede ser viejo (Next vuelve a mostrar pantallas ya visitadas): quien sabe de quién es la sesión es el
 * servidor, y solo su rechazo vacía la pantalla (en `fetchDeLaPersona`). Si no se pudo preguntar, se repite con el próximo evento;
 * cualquier otro pedido también lo aclara. No avisa nada a las demás pestañas.
 */
export async function comprobarPersona(): Promise<void> {
  if (!sospecha || comprobando) return;
  comprobando = true;
  sospecha = false;
  let respondio = false;
  try {
    const r = await fetchDeLaPersona("/bandeja/api/datos/contadores", { cache: "no-store", signal: AbortSignal.timeout(TOPE_COMPROBAR_MS) });
    respondio = r.status < 500;
  } catch {
    // Sin red no se sabe.
  }
  comprobando = false;
  if (!respondio) sospecha = true;
  // Llegó otro aviso mientras se preguntaba.
  else if (sospecha) void comprobarPersona();
}

/** Una acción que redirige rechaza su promesa en el navegador: así avisa Next que hay que ir a otra página. */
const redirige = (e: unknown) => String((e as { digest?: unknown } | null)?.digest).startsWith("NEXT_REDIRECT");

/** Sale y se lo avisa a las demás pestañas. Si no se pudo salir, no se olvida nada. */
export async function salirDeTodas(salir: () => Promise<void>): Promise<void> {
  try {
    await salir();
  } catch (error) {
    if (redirige(error)) {
      alCambiar.forEach((f) => f());
      anunciar({ salio: true });
    }
    throw error;
  }
}

/** `fetch` al servidor de la consola, diciendo de quién es la pantalla. */
export async function fetchDeLaPersona(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const persona = actual;
  if (persona) headers.set("X-Bandeja-Persona", persona);
  const r = await fetch(url, { ...init, headers });
  // Si mientras tanto la pantalla pasó a ser de otra, el rechazo es para la anterior.
  if (persona === actual && r.headers.get("x-bandeja-otra-persona")) dejarPantalla("/bandeja");
  return r;
}
