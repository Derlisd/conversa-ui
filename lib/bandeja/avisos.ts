/** Qué hace la pantalla con cada evento en vivo, y los avisos (sonido y notificación) que la persona activa. */
import { useSyncExternalStore } from "react";
import type { EventoCliente } from "./eventos";

export type TipoAviso = "asignada" | "mencion";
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
      return todo;
    case "mensaje.estado":
      return { ...NADA, releerMensaje: enHilo && typeof e.datos?.mensajeId === "string" ? e.datos.mensajeId : null };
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
};
const CLAVE = "bandeja:avisos";
const APAGADOS: Preferencias = { activos: false, sonido: true };
const oyentes = new Set<() => void>();
let leido: { crudo: string | null; valor: Preferencias } = { crudo: null, valor: APAGADOS };

export function leerPreferencias(): Preferencias {
  let crudo: string | null = null;
  try {
    crudo = localStorage.getItem(CLAVE);
  } catch {
    // Con el almacenamiento bloqueado quedan apagados.
  }
  if (crudo === leido.crudo) return leido.valor;
  let valor = APAGADOS;
  try {
    const p = JSON.parse(crudo ?? "null") as Partial<Preferencias> | null;
    valor = { activos: p?.activos === true, sonido: p?.sonido !== false };
  } catch {
    // Lo que no se entiende vale como apagado.
  }
  leido = { crudo, valor };
  return valor;
}

export function cambiarPreferencia(p: Partial<Preferencias>): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...leerPreferencias(), ...p }));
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
  cambiarPreferencia({ activos: true, sonido: true });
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

/** Una acción masiva o una reconexión traen varios juntos: se avisa una vez. */
const JUNTAR_MS = 800;
const TEXTOS: Record<TipoAviso, (n: number) => string> = {
  asignada: (n) => (n === 1 ? "Te asignaron una conversación" : `Te asignaron ${n} conversaciones`),
  mencion: (n) => (n === 1 ? "Te mencionaron en una nota" : `Te mencionaron en ${n} conversaciones`),
};

/** Sin nombre, teléfono ni texto del cliente: se ve también con la pantalla bloqueada. */
function notificar(tipo: TipoAviso, ids: string[], abrir: (id: string) => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // La misma `tag`: con la bandeja en dos pestañas se ve una sola.
    const n = new Notification(TEXTOS[tipo](ids.length), { body: "Tocá para abrir la bandeja.", tag: `bandeja-${tipo}` });
    n.onclick = () => {
      window.focus();
      abrir(ids[0]);
      n.close();
    };
  } catch {
    // Chrome en Android no deja crearlas desde la página: queda el sonido.
  }
}

export function crearAvisador(o: { abrir(id: string): void; sonar?(): void }): { avisar(tipo: TipoAviso, id: string): void; parar(): void } {
  let juntos = new Map<TipoAviso, Set<string>>();
  let turno: ReturnType<typeof setTimeout> | undefined;
  function salir() {
    turno = undefined;
    const ahora = juntos;
    juntos = new Map();
    const { activos, sonido } = leerPreferencias();
    if (!activos) return;
    if (sonido) (o.sonar ?? sonar)();
    if (document.visibilityState === "visible" && document.hasFocus()) return;
    for (const [tipo, ids] of ahora) notificar(tipo, [...ids], o.abrir);
  }
  return {
    avisar(tipo, id) {
      juntos.set(tipo, (juntos.get(tipo) ?? new Set()).add(id));
      turno ??= setTimeout(salir, JUNTAR_MS);
    },
    parar() {
      clearTimeout(turno);
      turno = undefined;
      juntos = new Map();
    },
  };
}
