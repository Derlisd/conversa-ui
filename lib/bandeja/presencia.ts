/** Quién más está viendo o escribiendo en cada conversación, y mis propias señales. Todo vence solo: perder una no deja a nadie colgado. */
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { EventoCliente } from "./eventos";
import type { Nombres } from "./nombres";
import { fetchDeLaPersona } from "./persona";
import { useEntrada } from "./redactor";

export type Senal = "viendo" | "escribiendo";
export type SenalesDeConversacion = Record<Senal, string[]>;

/** «Estoy viendo» / «estoy escribiendo». Si se pierde no pasa nada: vence sola y se vuelve a mandar. */
export async function avisarSenal(conversacionId: string, senal: Senal, activo?: boolean): Promise<void> {
  const headers = { "Content-Type": "application/json", "X-Bandeja": "1" };
  await fetchDeLaPersona(`/bandeja/api/conversaciones/${conversacionId}/${senal}`, { method: "POST", headers, body: JSON.stringify({ activo }), keepalive: true }).catch(() => undefined);
}

/** Lo que vive cada señal en la API, para las que llegan por lectura (sin `ttlSegundos`). */
const TTL_S: Record<Senal, number> = { viendo: 30, escribiendo: 6 };
/** Tope de conversaciones por lectura. */
const POR_PEDIDO = 100;
const JUNTAR_MS = 20;

export type Presencia = {
  suscribir(avisar: () => void): () => void;
  de(conversacionId: string): SenalesDeConversacion;
  aplicar(e: EventoCliente): void;
  /** Sigue esas conversaciones: pregunta una vez quién está, y después alcanza con los eventos. Devuelve cómo dejar de seguirlas. */
  seguir(ids: string[]): () => void;
  /** Tras un corte pudieron perderse señales: se vuelve a preguntar. */
  reiniciar(): void;
  parar(): void;
};

export function crearPresencia(yo: string): Presencia {
  /** Por `<conversación> <señal> <persona>`. `activa: false` recuerda que se fue, por si llega una lectura anterior. */
  const senales = new Map<string, { activa: boolean; vence: number; orden: number }>();
  const seguidas = new Map<string, number>();
  const sabidas = new Set<string>();
  const porPreguntar = new Set<string>();
  const oyentes = new Set<() => void>();
  let orden = 0;
  let vencimiento: ReturnType<typeof setTimeout> | undefined;
  let lectura: ReturnType<typeof setTimeout> | undefined;

  function anotar(conversacionId: string, senal: Senal, persona: string, activa: boolean, ttlS: number) {
    if (persona !== yo) senales.set(`${conversacionId} ${senal} ${persona}`, { activa, vence: Date.now() + ttlS * 1000, orden });
  }

  function avisar() {
    clearTimeout(vencimiento);
    const ahora = Date.now();
    for (const [llave, s] of senales) if (s.vence <= ahora) senales.delete(llave);
    if (senales.size) vencimiento = setTimeout(avisar, Math.min(...[...senales.values()].map((s) => s.vence)) - ahora);
    oyentes.forEach((f) => f());
  }

  async function preguntar(ids: string[]) {
    const pedida = ++orden;
    try {
      const r = await fetchDeLaPersona(`/bandeja/api/senales?conversaciones=${ids.join(",")}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const leidas = (await r.json()) as Record<string, SenalesDeConversacion>;
      for (const [id, porSenal] of Object.entries(leidas)) {
        for (const senal of ["viendo", "escribiendo"] as const) {
          // Lo que llegó en vivo después de preguntar es más nuevo.
          for (const persona of porSenal[senal] ?? []) if ((senales.get(`${id} ${senal} ${persona}`)?.orden ?? -1) < pedida) anotar(id, senal, persona, true, TTL_S[senal]);
        }
      }
      avisar();
    } catch {
      // Sin esa foto quedan los eventos: quien sigue ahí renueva en 20 s.
    }
  }

  function programarLectura() {
    lectura ??= setTimeout(() => {
      lectura = undefined;
      const ids = [...porPreguntar].filter((id) => seguidas.has(id));
      porPreguntar.clear();
      for (let i = 0; i < ids.length; i += POR_PEDIDO) void preguntar(ids.slice(i, i + POR_PEDIDO));
    }, JUNTAR_MS);
  }

  return {
    suscribir(f) {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    de(conversacionId) {
      const salida: SenalesDeConversacion = { viendo: [], escribiendo: [] };
      for (const [llave, { activa }] of senales) {
        const [id, senal, persona] = llave.split(" ");
        if (activa && id === conversacionId) salida[senal as Senal].push(persona);
      }
      return salida;
    },
    aplicar({ tipo, conversacionId, datos }) {
      const senal = tipo === "presencia.viendo" ? "viendo" : tipo === "presencia.escribiendo" ? "escribiendo" : null;
      if (!senal || typeof datos?.usuarioId !== "string") return;
      const ttl = typeof datos.ttlSegundos === "number" && datos.ttlSegundos > 0 ? datos.ttlSegundos : TTL_S[senal];
      anotar(conversacionId, senal, datos.usuarioId, datos.activo !== false, ttl);
      avisar();
    },
    seguir(ids) {
      for (const id of ids) {
        seguidas.set(id, (seguidas.get(id) ?? 0) + 1);
        if (sabidas.has(id)) continue;
        sabidas.add(id);
        porPreguntar.add(id);
        programarLectura();
      }
      return () => {
        for (const id of ids) {
          const quedan = seguidas.get(id)! - 1;
          if (quedan) seguidas.set(id, quedan);
          else seguidas.delete(id);
        }
      };
    },
    reiniciar() {
      sabidas.clear();
      for (const id of seguidas.keys()) {
        sabidas.add(id);
        porPreguntar.add(id);
      }
      if (porPreguntar.size) programarLectura();
    },
    parar() {
      clearTimeout(vencimiento);
      clearTimeout(lectura);
      lectura = undefined;
      senales.clear();
      sabidas.clear();
    },
  };
}

/** Sin proveedor (solo lectura) no hay señales. */
export const ContextoPresencia = createContext<{ presencia: Presencia; nombres: Nombres } | null>(null);

const sinSuscribir = () => () => undefined;

/** Quién más está en esas conversaciones. Solo redibuja a quien lo usa, y solo si cambió alguna de las suyas. */
export function usePresenciaDeConversaciones(ids: string[]): Map<string, SenalesDeConversacion> {
  const presencia = useContext(ContextoPresencia)?.presencia;
  const clave = ids.join(" ");
  useEffect(() => (clave ? presencia?.seguir(clave.split(" ")) : undefined), [presencia, clave]);
  const leer = () => (presencia ? JSON.stringify(ids.map((id) => [id, presencia.de(id)])) : "[]");
  const foto = useSyncExternalStore(presencia?.suscribir ?? sinSuscribir, leer, () => "[]");
  return useMemo(() => new Map(JSON.parse(foto) as [string, SenalesDeConversacion][]), [foto]);
}

function quienes(personas: string[], verbo: string, nombre: (id: string) => string | null | undefined) {
  if (!personas.length) return null;
  const [primera, segunda] = personas.map((id) => nombre(id) ?? "Alguien");
  if (personas.length === 1) return `${primera} está ${verbo}`;
  return `${primera} y ${personas.length === 2 ? segunda : `${personas.length - 1} más`} están ${verbo}`;
}

export function fraseDePresencia({ viendo, escribiendo }: SenalesDeConversacion, nombre: (id: string) => string | null | undefined): string | null {
  const soloViendo = viendo.filter((id) => !escribiendo.includes(id));
  return [quienes(escribiendo, "escribiendo…", nombre), quienes(soloViendo, "viendo", nombre)].filter(Boolean).join(" · ") || null;
}

const RENOVAR_VIENDO_MS = 20_000;
const RENOVAR_ESCRIBIENDO_MS = 3_000;

/** Avisa que estoy viendo la conversación mientras la pestaña esté a la vista. */
export function useSenalViendo(id: string, activa: boolean): void {
  useEffect(() => {
    if (!activa) return;
    let cada: ReturnType<typeof setInterval> | undefined;
    const empezar = () => {
      void avisarSenal(id, "viendo", true);
      cada = setInterval(() => void avisarSenal(id, "viendo", true), RENOVAR_VIENDO_MS);
    };
    const dejar = () => {
      if (cada === undefined) return;
      clearInterval(cada);
      cada = undefined;
      void avisarSenal(id, "viendo", false);
    };
    const mirar = () => {
      if (document.visibilityState === "hidden") dejar();
      else if (cada === undefined) empezar();
    };
    mirar();
    document.addEventListener("visibilitychange", mirar);
    // Cerrar la pestaña no desmonta: sin esto quedaría «viendo» hasta que venza.
    window.addEventListener("pagehide", dejar);
    return () => {
      document.removeEventListener("visibilitychange", mirar);
      window.removeEventListener("pagehide", dejar);
      dejar();
    };
  }, [id, activa]);
}

/** Avisa que le estoy escribiendo al cliente. Mira el borrador, así el redactor no se entera; una nota interna no avisa nunca. */
export function useSenalEscribiendo(id: string, llave: string, activa: boolean): void {
  const { borrador, envio } = useEntrada(llave);
  const { texto, modo } = borrador;
  const antes = useRef({ texto, envio });
  const ultima = useRef(-Infinity);

  useEffect(() => {
    const previo = antes.current;
    antes.current = { texto, envio };
    const enCurso = Date.now() - ultima.current < TTL_S.escribiendo * 1000;
    if (enCurso && (!activa || modo === "nota" || !texto)) {
      ultima.current = -Infinity;
      void avisarSenal(id, "escribiendo", false);
      return;
    }
    // Si a la vez cambió el envío, el texto lo cambió la pantalla (salió, o volvió porque falló), no la persona.
    if (!activa || modo === "nota" || !texto || texto === previo.texto || envio !== previo.envio) return;
    if (Date.now() - ultima.current < RENOVAR_ESCRIBIENDO_MS) return;
    ultima.current = Date.now();
    void avisarSenal(id, "escribiendo", true);
  }, [id, activa, texto, modo, envio]);

  useEffect(
    () => () => {
      if (Date.now() - ultima.current < TTL_S.escribiendo * 1000) void avisarSenal(id, "escribiendo", false);
      ultima.current = -Infinity;
    },
    [id],
  );
}
