/** Lo que comparten las pruebas de filtros, vistas y masivo: una fila de ejemplo y una navegación como la de Next. */
import type { FilaBandeja } from "@/lib/bandeja/tipos";

export const C1 = "b5d2cc4e-8c60-42ca-baa5-edd41f0ce7e1";
export const C2 = "12b0c291-6d93-44f6-823a-6d30d696fbff";
export const C3 = "7c1a9d52-1f0e-4a8b-9a3d-2b6c5d4e3f21";
export const U1 = "0f5b6a1c-2d3e-4f50-8a9b-0c1d2e3f4a5b";

export const fila = (id: string, nombre: string, extra: Partial<FilaBandeja> = {}): FilaBandeja => ({
  id,
  estado: "HUMANO",
  canal_id: "k",
  canal: { id: "k", nombre: "Canal", tipo: "WEBHOOK" },
  contacto: { id: `p-${id}`, nombre, telefono: null },
  ultimo_mensaje: { direccion: "ENTRANTE", tipo: "TEXTO", texto: "Hola", es_audio: false, fecha: new Date().toISOString() },
  ultimo_mensaje_en: new Date().toISOString(),
  ultimo_entrante_id: `m-${id}`,
  no_leidos: 0,
  menciones_sin_leer: 0,
  asignado: null,
  equipo_id: null,
  etiquetas: [],
  prioridad: { puntaje: 0, motivo: null, texto: null },
  ventana: { aplica: false, abierta: true, vence_en: null },
  pospuesta_hasta: null,
  pospuesta_hasta_respuesta: false,
  ...extra,
});

export const paginado = <T,>(items: T[]) => ({ items, total: items.length, pagina: 1, tamanio: 20 });

/** Como en Next: `pushState`/`replaceState` y Atrás actualizan `useSearchParams`. */
export async function navegacionFalsa() {
  const { useSyncExternalStore } = await import("react");
  const oyentes = new Set<() => void>();
  const avisar = () => oyentes.forEach((f) => f());
  for (const metodo of ["pushState", "replaceState"] as const) {
    const original = window.history[metodo].bind(window.history);
    window.history[metodo] = (...args) => {
      original(...args);
      avisar();
    };
  }
  window.addEventListener("popstate", avisar);
  const suscribir = (f: () => void) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  };
  return {
    useRouter: () => ({ refresh: () => undefined }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(suscribir, () => window.location.search)),
  };
}
