/** Qué hace la pantalla con cada evento en vivo, y los avisos (sonido y notificación) que la persona activa. */
import { useSyncExternalStore } from "react";
import type { EventoCliente } from "./eventos";
import { usuarioActual } from "./persona";

export type TipoAviso = "asignada" | "mencion" | "mensaje";
export type PlanDeEvento = {
  /** El id del mensaje a releer entero: su estado, y también el adjunto que terminó de bajar. */
  releerMensaje: string | null;
  refrescarHilo: boolean;
  refrescarLista: boolean;
  refrescarContadores: boolean;
  /** La conversación que dejó de verse. */
  quitar: string | null;
  avisar: TipoAviso | null;
};

type ContextoDeEvento = { abierta: string | null; yo: string; mias: ReadonlySet<string>; accionesPropias: ReadonlySet<string> };

const NADA: PlanDeEvento = { releerMensaje: null, refrescarHilo: false, refrescarLista: false, refrescarContadores: false, quitar: null, avisar: null };

/** El panel del cliente nunca se relee por un evento: es caro y tiene su propio «Actualizar». */
export function planDeEvento(e: EventoCliente, { abierta, yo, mias, accionesPropias }: ContextoDeEvento): PlanDeEvento {
  const id = e.conversacionId;
  const enHilo = id === abierta;
  const todo = { ...NADA, refrescarHilo: enHilo, refrescarLista: true, refrescarContadores: true };
  switch (e.tipo) {
    case "mensaje.nuevo":
      return { ...todo, avisar: e.datos?.direccion === "ENTRANTE" && e.asignadoA === yo ? "mensaje" : null };
    case "mensaje.estado":
      // Uno que falló puede ser el primero de un canal caído, que se avisa con los contadores.
      return { ...NADA, refrescarContadores: e.datos?.estado === "FALLIDO", releerMensaje: enHilo && typeof e.datos?.mensajeId === "string" ? e.datos.mensajeId : null };
    // Los contadores no cambian con la etapa; el hilo sí, que la anota.
    case "conversacion.etapa":
      return { ...NADA, refrescarHilo: enHilo, refrescarLista: true };
    case "nota.nueva":
      return { ...NADA, refrescarHilo: enHilo };
    case "mencion":
      return e.datos?.usuarioId === yo ? { ...todo, avisar: "mencion" } : NADA;
    case "conversacion.oculta":
      return { ...NADA, quitar: id, refrescarContadores: true };
    case "conversacion.cambio": {
      if (e.datos?.cambio === "lectura") return e.datos.usuarioId === yo && !accionesPropias.has(id) ? { ...todo, refrescarHilo: false } : NADA;
      const meLaDieron = e.datos?.cambio === "asignacion" && e.asignadoA === yo && !mias.has(id) && !accionesPropias.has(id);
      return { ...todo, avisar: meLaDieron ? "asignada" : null };
    }
    default:
      return NADA;
  }
}

const TITULO = "Bandeja — Novasis Conecta";
export const tituloDePestania = (noLeidas: number): string => (noLeidas > 0 ? `(${noLeidas}) ${TITULO}` : TITULO);

export type Preferencias = {
  /** La persona apretó «Activar avisos». */
  activos: boolean;
  sonido: boolean;
  /** Que me asignen una o me mencionen. */
  asignaciones: boolean;
  /** Lo que escribe el cliente en las mías. */
  mensajes: boolean;
  /** Al resolver una, abrir la que sigue. No depende de que los avisos estén activados. */
  siguiente: boolean;
};
/** De cada persona, con cualquiera de sus empresas: en una computadora compartida, una no le activa los avisos a otra. */
const clave = () => ["bandeja:avisos", usuarioActual()].filter(Boolean).join(":");
const APAGADOS: Preferencias = { activos: false, sonido: true, asignaciones: true, mensajes: true, siguiente: true };
const oyentes = new Set<() => void>();
let leido: { crudo: string | null; valor: Preferencias } = { crudo: null, valor: APAGADOS };

export function leerPreferencias(): Preferencias {
  let crudo: string | null = null;
  try {
    crudo = localStorage.getItem(clave());
  } catch {
    // Con el almacenamiento bloqueado quedan apagados.
  }
  if (crudo === leido.crudo) return leido.valor;
  let valor = APAGADOS;
  try {
    const p = JSON.parse(crudo ?? "null") as Partial<Preferencias> | null;
    valor = { activos: p?.activos === true, sonido: p?.sonido !== false, asignaciones: p?.asignaciones !== false, mensajes: p?.mensajes !== false, siguiente: p?.siguiente !== false };
  } catch {
    // Lo que no se entiende vale como apagado.
  }
  leido = { crudo, valor };
  return valor;
}

export function cambiarPreferencia(p: Partial<Preferencias>): void {
  try {
    localStorage.setItem(clave(), JSON.stringify({ ...leerPreferencias(), ...p }));
  } catch {
    // No se puede guardar: no hay avisos.
  }
  oyentes.forEach((f) => f());
}

function suscribir(f: () => void) {
  oyentes.add(f);
  // Lo cambiado en otra pestaña vale también acá.
  window.addEventListener("storage", f);
  return () => {
    oyentes.delete(f);
    window.removeEventListener("storage", f);
  };
}
export const usePreferencias = (): Preferencias => useSyncExternalStore(suscribir, leerPreferencias, () => APAGADOS);

/** Solo desde el botón: el navegador pide permiso una única vez. */
export async function activarAvisos(): Promise<void> {
  prepararSonido();
  cambiarPreferencia({ activos: true });
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  await Notification.requestPermission();
  oyentes.forEach((f) => f());
}

let audio: AudioContext | null = null;
/** El navegador solo deja sonar después de un gesto de la persona: se llama desde un clic o una tecla. */
export function prepararSonido(): void {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume().catch(() => undefined);
}

/** Dos notas cortas y suaves. */
export function sonar(): void {
  if (audio?.state !== "running") return;
  const ya = audio.currentTime;
  for (const [i, hz] of [660, 880].entries()) {
    const nota = audio.createOscillator();
    const volumen = audio.createGain();
    const desde = ya + i * 0.12;
    nota.frequency.value = hz;
    volumen.gain.setValueAtTime(0.0001, desde);
    volumen.gain.exponentialRampToValueAtTime(0.12, desde + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, desde + 0.22);
    nota.connect(volumen).connect(audio.destination);
    nota.start(desde);
    nota.stop(desde + 0.24);
  }
}

const TEXTOS: Record<TipoAviso, (n: number) => string> = {
  asignada: (n) => (n === 1 ? "Te asignaron una conversación" : `Te asignaron ${n} conversaciones`),
  mencion: (n) => (n === 1 ? "Te mencionaron en una nota" : `Te mencionaron en ${n} conversaciones`),
  mensaje: (n) => (n === 1 ? "Mensajes nuevos en una conversación tuya" : `Mensajes nuevos en ${n} conversaciones tuyas`),
};
/** Hasta tantas conversaciones con mensajes nuevos va una notificación por cada una; con más, una sola. */
const POR_SEPARADO = 3;

/** Sin nombre, teléfono ni texto del cliente: se ve también con la pantalla bloqueada. */
function notificar(tipo: TipoAviso, ids: string[], abrir: (id: string) => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (tipo === "mensaje" && ids.length > 1 && ids.length <= POR_SEPARADO) return ids.forEach((id) => notificar(tipo, [id], abrir));
  try {
    // La misma `tag` reemplaza a la anterior: los mensajes de una conversación no se apilan.
    const tag = tipo === "mensaje" && ids.length === 1 ? `bandeja-mensaje-${ids[0]}` : `bandeja-${tipo}`;
    const n = new Notification(TEXTOS[tipo](ids.length), { body: "Tocá para abrir la bandeja.", tag });
    n.onclick = () => {
      window.focus();
      abrir(ids[0]);
      n.close();
    };
  } catch {
    // Chrome en Android no deja crearlas desde la página: queda el sonido.
  }
}

/**
 * Una acción masiva o una reconexión traen varios juntos: se avisa una vez. La pestaña que está al frente sale antes, y de las
 * demás, primero la que puede sonar: la primera avisa y las otras callan.
 */
const JUNTAR_MS = { alFrente: 400, detras: 700, muda: 900 };
/** Lo avisado por otra pestaña hasta este rato antes de que me llegara a mí es lo mismo. */
const MISMO_MS = 2_000;
/** El turno entre pestañas se suelta recién cuando a las demás ya les llegó qué se avisó. */
const REPARTIR_MS = 150;

const alFrente = () => document.visibilityState === "visible" && document.hasFocus();
/** Una pestaña a la vez, donde el navegador lo permite (solo en páginas seguras). */
const deAUna = async (f: () => Promise<void>): Promise<void> => {
  if (navigator.locks) await navigator.locks.request("bandeja-avisos", f);
  else await f();
};

type Opciones = {
  abrir(id: string): void;
  /** La conversación que se está mostrando. */
  abierta(): string | null;
  sonar?(): void;
};
type Avisador = { avisar(tipo: TipoAviso, id: string): void; parar(): void };

export function crearAvisador(o: Opciones): Avisador {
  /** Por `<tipo> <conversación>`: cuándo llegó el último. */
  let juntos = new Map<string, number>();
  /** Lo que ya avisó (o está mostrando) otra pestaña, y cuándo. */
  const deOtras = new Map<string, number>();
  let turno: ReturnType<typeof setTimeout> | undefined;
  const canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("bandeja-avisos");
  if (canal) canal.onmessage = (e: MessageEvent<string[]>) => e.data.forEach((clave) => deOtras.set(clave, Date.now()));

  async function emitir(ahora: Map<string, number>) {
    const nuevas = [...ahora].filter(([clave, llego]) => (deOtras.get(clave) ?? -Infinity) < llego - MISMO_MS).map(([clave]) => clave);
    const { activos, sonido, asignaciones, mensajes } = leerPreferencias();
    const porTipo = new Map<TipoAviso, string[]>();
    for (const clave of nuevas) {
      const [tipo, id] = clave.split(" ") as [TipoAviso, string];
      if (tipo === "mensaje" ? mensajes : asignaciones) porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), id]);
    }
    if (!activos || !porTipo.size) return;
    canal?.postMessage(nuevas);
    if (sonido) (o.sonar ?? sonar)();
    if (!alFrente()) for (const [tipo, ids] of porTipo) notificar(tipo, ids, o.abrir);
    if (canal) await new Promise((listo) => setTimeout(listo, REPARTIR_MS));
  }

  return {
    avisar(tipo, id) {
      const clave = `${tipo} ${id}`;
      if (tipo === "mensaje" && alFrente() && o.abierta() === id) {
        // La persona lo está viendo: tampoco lo avisa otra pestaña.
        juntos.delete(clave);
        canal?.postMessage([clave]);
        return;
      }
      juntos.set(clave, Date.now());
      turno ??= setTimeout(
        () => {
          turno = undefined;
          const ahora = juntos;
          juntos = new Map();
          void deAUna(() => emitir(ahora)).catch(() => undefined);
        },
        alFrente() ? JUNTAR_MS.alFrente : audio?.state === "running" ? JUNTAR_MS.detras : JUNTAR_MS.muda,
      );
    },
    parar() {
      clearTimeout(turno);
      turno = undefined;
      juntos = new Map();
      canal?.close();
    },
  };
}
