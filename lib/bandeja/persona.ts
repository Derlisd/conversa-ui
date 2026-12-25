/**
 * De quién es la pantalla. Lo que queda en memoria (borradores, avisos pendientes) sobrevive a salir y volver a entrar sin recargar
 * la página: con otra persona se olvida, y las preferencias guardadas en el navegador son de cada una. Todas las pestañas comparten
 * la sesión: si en una se sale o entra otra persona, las demás se vacían y empiezan de nuevo. La misma persona con otra empresa cuenta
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
    else if (data.entro !== persona) dejarPantalla("/bandeja");
  };
  canal = propio;
  anunciarEntrada(persona);
  return () => {
    propio.close();
    if (canal === propio) canal = null;
  };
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
  if (actual) headers.set("X-Bandeja-Persona", actual);
  const r = await fetch(url, { ...init, headers });
  if (r.headers.get("x-bandeja-otra-persona")) dejarPantalla("/bandeja");
  return r;
}
