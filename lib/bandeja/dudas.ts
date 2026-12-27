/**
 * Los envíos de los que no llegó respuesta: se le pregunta a la API por su `clave_cliente` hasta que diga qué pasó. Lo pendiente se
 * anota en la pestaña (solo identificadores, nunca el texto) para poder preguntar también después de recargar la página.
 */
import { pedir } from "./cliente";
import { ErrorBandeja } from "./errores";
import { personaActual } from "./persona";
import type { MensajeEnviado } from "./tipos";

export type Duda = {
  conversacionId: string;
  clave: string;
  clase: "mensaje" | "nota" | "reintento";
  /** El que falló, si es un reintento. */
  mensajeId?: string;
};

/** Lo que quedó registrado. Una nota no tiene estado: no se le entrega a nadie. */
export type Comprobado = Omit<MensajeEnviado, "estado"> & { estado: MensajeEnviado["estado"] | null };
/** Con la persona (y la empresa) que lo mandó. */
type Guardada = Duda & { persona: string | null };
type Respuesta = { estado: "REGISTRADO"; mensaje: Comprobado } | { estado: "EN_CURSO" } | { estado: "ANULADO" };

type Atento = {
  /** Se aclaró: lo que se registró o `null` si no salió, y ya no puede salir. */
  onListo(m: Comprobado | null): void;
  /** Sigue sin saberse: con el error de la consulta, o `null` si está en curso. */
  onSigue(error: unknown): void;
};

const GUARDADAS = "bandeja:en-duda";
const esDuda = (d: Partial<Guardada> | null) => Boolean(d && [d.conversacionId, d.clave, d.clase].every((v) => typeof v === "string"));

function leer(): Guardada[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(GUARDADAS) ?? "[]");
    return Array.isArray(v) ? v.filter(esDuda) : [];
  } catch {
    return [];
  }
}
function guardar(dudas: Guardada[]) {
  try {
    if (dudas.length) sessionStorage.setItem(GUARDADAS, JSON.stringify(dudas));
    else sessionStorage.removeItem(GUARDADAS);
  } catch {
    // Sin almacenamiento solo se pierde poder comprobarlo después de recargar.
  }
}

/** Antes de mandar: si la página se recarga con el pedido en el aire, también queda en duda. */
export const anotarDuda = (d: Duda): void => guardar([...leer().filter((x) => x.clave !== d.clave), { ...d, persona: personaActual() }]);

/** Ya se sabe qué pasó (o no importa más). */
export function soltarDuda(clave: string): void {
  clearTimeout(enEspera.get(clave)?.reloj);
  enEspera.delete(clave);
  guardar(leer().filter((d) => d.clave !== clave));
}

/** Las que quedaron de esta persona en esta empresa. Las demás que haya en la pestaña se olvidan. */
export function dudasGuardadas(): Duda[] {
  const mias = leer().filter((d) => d.persona === personaActual());
  guardar(mias);
  return mias;
}

export function olvidarDudas(): void {
  for (const { reloj } of enEspera.values()) clearTimeout(reloj);
  enEspera.clear();
  guardar([]);
}

/** Cuánto esperar antes de cada consulta. La primera deja terminar un pedido que solo perdió la respuesta. */
const ESPERAS_MS = [1_000, 2_000, 4_000, 8_000, 15_000];
const ESPERA_MAXIMA_MS = 30_000;
const TOPE_CONSULTA_MS = 20_000;

type Espera = { duda: Duda; atento: Atento; vez: number; preguntando: boolean; reloj?: ReturnType<typeof setTimeout> };
const enEspera = new Map<string, Espera>();
let atentoALaRed = false;

export const seEstaComprobando = (clave: string): boolean => enEspera.has(clave);

export function comprobar(duda: Duda, atento: Atento): void {
  if (!atentoALaRed && typeof window !== "undefined") {
    atentoALaRed = true;
    window.addEventListener("online", () => [...enEspera.keys()].forEach(comprobarYa));
  }
  clearTimeout(enEspera.get(duda.clave)?.reloj);
  const e: Espera = { duda, atento, vez: 0, preguntando: false };
  enEspera.set(duda.clave, e);
  programar(e);
}

function programar(e: Espera, minimo = 0) {
  e.reloj = setTimeout(() => void preguntar(e), Math.max(minimo, ESPERAS_MS[e.vez++] ?? ESPERA_MAXIMA_MS));
}

/** Sin esperar el turno. */
export function comprobarYa(clave: string): void {
  const e = enEspera.get(clave);
  if (e) void preguntar(e);
}

async function preguntar(e: Espera): Promise<void> {
  if (e.preguntando) return;
  e.preguntando = true;
  clearTimeout(e.reloj);
  const { conversacionId, clave } = e.duda;
  let r: Respuesta | null = null;
  let error: unknown = null;
  try {
    r = await pedir<Respuesta>(`conversaciones/${conversacionId}/envios/${clave}/comprobar`, { metodo: "POST", signal: AbortSignal.timeout(TOPE_CONSULTA_MS) });
  } catch (x) {
    error = x;
  }
  e.preguntando = false;
  // Mientras tanto se descartó, o salió otra persona.
  if (enEspera.get(clave) !== e) return;
  if (r?.estado === "REGISTRADO" || r?.estado === "ANULADO") {
    soltarDuda(clave);
    return e.atento.onListo(r.estado === "REGISTRADO" ? r.mensaje : null);
  }
  programar(e, error instanceof ErrorBandeja ? error.esperaMs : 0);
  e.atento.onSigue(error);
}

/** Solo un 4xx es una decisión de la API. Sin respuesta o con un 5xx, aunque traiga código, no se sabe si llegó a hacerlo. */
export const esIncierto = (e: unknown): boolean => !(e instanceof ErrorBandeja) || e.status < 400 || (e.status >= 500 && !SIN_HABER_SALIDO.has(e.codigo ?? ""));
/** Errores del servidor que dicen que no llegó a registrar nada: no hay duda que aclarar. */
const SIN_HABER_SALIDO = new Set(["NO_SE_PUDO_COMPROBAR"]);

/** La API no conoce ese envío (o no conoce la consulta): seguir preguntando puede no aclararlo nunca. */
export const noLoConoce = (e: unknown): boolean => e instanceof ErrorBandeja && (e.status === 404 || e.status === 400);
