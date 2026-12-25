/** El hilo de una conversación: orden y fusión de páginas (puro) y el hook que lo trae de la API. Lo usan componentes de cliente. */
import { useCallback, useEffect, useReducer, useRef } from "react";
import { pedir } from "./cliente";
import { ErrorBandeja, fallaDe, mensajeDeError, type Falla } from "./errores";
import type { DetalleConversacion, ItemHilo } from "./tipos";

export type ItemConFecha = Exclude<ItemHilo, { clase: "ciclo" }>;
type PaginaHilo = { items: ItemHilo[]; siguiente: string | null; leido_hasta: string | null };

export const claveDeItem = (i: ItemHilo): string => `${i.clase}:${i.clase === "ciclo" ? i.conversacion_id : i.id}`;
export const tieneFecha = (i: ItemHilo): i is ItemConFecha => i.clase !== "ciclo";

/** Con la misma fecha manda el mismo desempate que la API (que ordena de nuevo a viejo: evento, mensaje, nota). */
const RANGO = { nota: 0, mensaje: 1, evento: 2 } as const;
const comparar = (a: ItemConFecha, b: ItemConFecha) =>
  Date.parse(a.fecha) - Date.parse(b.fecha) || RANGO[a.clase] - RANGO[b.clase] || a.id.length - b.id.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Suma ítems a los que ya hay y devuelve todo de viejo a nuevo. El nuevo reemplaza al repetido. Cada `ciclo` (sin fecha propia, y
 * que puede llegar en la página siguiente a la de sus ítems) queda antes del primer ítem de su conversación.
 */
export function fusionarHilo(actual: ItemHilo[], nuevos: ItemHilo[]): ItemHilo[] {
  const todos = [...new Map([...actual, ...nuevos].map((i) => [claveDeItem(i), i])).values()];
  const ciclos = new Map(todos.flatMap((i) => (i.clase === "ciclo" ? [[i.conversacion_id, i] as const] : [])));
  return todos
    .filter(tieneFecha)
    .sort(comparar)
    .flatMap((i): ItemHilo[] => {
      const ciclo = ciclos.get(i.conversacion_id);
      ciclos.delete(i.conversacion_id);
      return ciclo ? [ciclo, i] : [i];
    });
}

/** La clave del primer mensaje del cliente posterior a `leidoHasta` (`null`: nunca la leyó). */
export function primerNoLeido(items: ItemHilo[], leidoHasta: string | null): string | null {
  const desde = leidoHasta === null ? -Infinity : Date.parse(leidoHasta);
  const primero = items.find((i) => i.clase === "mensaje" && i.direccion === "ENTRANTE" && Date.parse(i.fecha) > desde);
  return primero ? claveDeItem(primero) : null;
}

type Estado = {
  id: string | null;
  detalle: DetalleConversacion | null;
  items: ItemHilo[];
  fase: "cargando" | "listo" | "error" | "cargandoMas";
  error?: string;
  codigo?: string | null;
  sesionVencida?: boolean;
  /** Lo último falló del lado de la API. */
  caida?: Falla;
  siguiente: string | null;
  /** Hasta dónde había leído esta persona al abrirla: leer ahora no mueve la marca «Nuevos». */
  leidoHasta: string | null;
  noDisponible: boolean;
  /** De cada ítem, qué pedido lo trajo: uno que salió antes no pisa al que salió después. */
  turnos: ReadonlyMap<string, number>;
  /** De cada ítem, el cursor de su página (`null`: la primera). */
  paginas: ReadonlyMap<string, string | null>;
};

type Accion =
  | { tipo: "abrir"; id: string | null }
  | { tipo: "cargando" }
  | { tipo: "pidiendoMas" }
  | { tipo: "inicio"; detalle: DetalleConversacion; pagina: PaginaHilo; turno: number; reemplazar?: boolean }
  | { tipo: "anteriores"; pagina: PaginaHilo; cursor: string; turno: number }
  /** Sin `cursor`: no vino en una página (lo que se acaba de mandar). */
  | { tipo: "items"; items: ItemHilo[]; cursor?: string | null; turno: number }
  | { tipo: "fallo"; error: unknown };

const vacio = (id: string | null): Estado => ({ id, detalle: null, items: [], fase: "cargando", siguiente: null, leidoHasta: null, noDisponible: false, turnos: new Map(), paginas: new Map() });

function sumar(e: Estado, items: ItemHilo[], turno: number, cursor?: string | null): Estado {
  const vigentes = items.filter((i) => (e.turnos.get(claveDeItem(i)) ?? 0) <= turno);
  const turnos = new Map(e.turnos);
  const paginas = new Map(e.paginas);
  for (const i of vigentes) {
    turnos.set(claveDeItem(i), turno);
    if (cursor !== undefined) paginas.set(claveDeItem(i), cursor);
  }
  return { ...e, items: fusionarHilo(e.items, vigentes), turnos, paginas };
}

const sinError = { error: undefined, codigo: undefined, sesionVencida: undefined, caida: undefined };

function reducir(e: Estado, a: Accion): Estado {
  switch (a.tipo) {
    case "abrir":
      return vacio(a.id);
    case "cargando":
      return { ...e, ...sinError, fase: "cargando" };
    case "pidiendoMas":
      return { ...e, ...sinError, fase: "cargandoMas" };
    case "inicio": {
      const { items, siguiente, leido_hasta } = a.pagina;
      const primera = e.detalle === null;
      // Sin nada en común con lo cargado quedaría un hueco en el medio: se empieza de nuevo.
      const hueco = siguiente !== null && e.items.length > 0 && !items.some((i) => tieneFecha(i) && e.paginas.has(claveDeItem(i)));
      const desdeCero = primera || hueco || a.reemplazar || !e.items.length;
      const base = hueco || a.reemplazar ? { ...vacio(e.id), leidoHasta: e.leidoHasta } : e;
      return {
        ...sumar(base, items, a.turno, null),
        ...sinError,
        detalle: a.detalle,
        fase: e.fase === "cargandoMas" && !desdeCero ? "cargandoMas" : "listo",
        siguiente: desdeCero ? siguiente : e.siguiente,
        leidoHasta: primera ? leido_hasta : e.leidoHasta,
        noDisponible: false,
      };
    }
    case "anteriores":
      // Mientras viajaba se empezó de nuevo: esta página ya no sigue a lo que hay.
      if (e.siguiente !== a.cursor) return { ...e, fase: "listo" };
      return { ...sumar(e, a.pagina.items, a.turno, a.cursor), fase: "listo", siguiente: a.pagina.siguiente };
    case "items":
      return sumar(e, a.items, a.turno, a.cursor);
    case "fallo": {
      const error = a.error instanceof ErrorBandeja ? a.error : null;
      if (error?.status === 404) return { ...vacio(e.id), fase: "listo", noDisponible: true };
      return { ...e, fase: e.detalle ? "listo" : "error", error: mensajeDeError(a.error), codigo: error?.codigo, sesionVencida: error?.status === 401, caida: fallaDe(a.error) };
    }
  }
}

/** Hasta cuántas páginas se busca un mensaje que se corrió de la suya porque entraron otros. */
const PAGINAS_AL_RELEER = 4;

export function useConversacion(id: string | null) {
  const [estado, despachar] = useReducer(reducir, id, vacio);
  const actual = useRef(estado);
  useEffect(() => {
    actual.current = estado;
  });
  /** Lo que se está pidiendo para la conversación abierta. Al cambiarla se corta todo y nada de eso se despacha. */
  const abierta = useRef<{ id: string; control: AbortController; enCurso: Map<string, { otra: boolean; promesa: Promise<unknown> }>; buscados: Map<string, Set<string>> } | null>(null);
  const turno = useRef(0);

  /** Una tarea por clave a la vez; lo que se pide mientras corre se junta en una sola vuelta más. Termina con el error, si falló. */
  const lanzar = useCallback((clave: string, tarea: (id: string, signal: AbortSignal) => Promise<void>, alFallar?: (e: unknown) => boolean): Promise<unknown> => {
    const sesion = abierta.current;
    if (!sesion) return Promise.resolve();
    const { signal } = sesion.control;
    const previa = sesion.enCurso.get(clave);
    if (previa) {
      previa.otra = true;
      return previa.promesa;
    }
    const propia = { otra: true, promesa: Promise.resolve() as Promise<unknown> };
    sesion.enCurso.set(clave, propia);
    const correr = async () => {
      while (propia.otra && !signal.aborted) {
        propia.otra = false;
        try {
          await tarea(sesion.id, signal);
        } catch (error) {
          // Lo que se pidió mientras tanto se atiende igual.
          if (!propia.otra) throw error;
        }
      }
    };
    propia.promesa = correr()
      .finally(() => sesion.enCurso.delete(clave))
      .catch((error: unknown) => {
        if (signal.aborted || alFallar?.(error)) return undefined;
        despachar({ tipo: "fallo", error });
        return error;
      });
    return propia.promesa;
  }, []);

  /** El próximo pedido de la primera página reemplaza lo cargado (el cursor de lo viejo ya no sirve). */
  const reemplazarTodo = useRef(false);
  const inicio = useCallback(
    () =>
      lanzar("inicio", async (conv, signal) => {
        const propio = ++turno.current;
        const reemplazar = reemplazarTodo.current;
        reemplazarTodo.current = false;
        const [detalle, pagina] = await Promise.all([
          pedir<DetalleConversacion>(`conversaciones/${conv}`, { signal }),
          pedir<PaginaHilo>(`conversaciones/${conv}/hilo`, { signal }),
        ]);
        signal.throwIfAborted();
        despachar({ tipo: "inicio", detalle, pagina, turno: propio, reemplazar });
      }),
    [lanzar],
  );

  useEffect(() => {
    despachar({ tipo: "abrir", id });
    if (!id) return;
    const sesion = { id, control: new AbortController(), enCurso: new Map(), buscados: new Map() };
    abierta.current = sesion;
    reemplazarTodo.current = false;
    void inicio();
    return () => {
      // Puede no ser la misma: `ocultar` empieza otra.
      abierta.current?.control.abort();
      abierta.current = null;
    };
  }, [id, inicio]);

  const traerInicio = useCallback(() => {
    if (actual.current.fase === "error") despachar({ tipo: "cargando" });
    return inicio();
  }, [inicio]);
  /** La primera página y el detalle, sin vaciar lo que hay. */
  const refrescar = useCallback(() => void traerInicio(), [traerInicio]);

  const siCursorVencido = useCallback(
    (error: unknown) => {
      const vencido = error instanceof ErrorBandeja && error.codigo === "CURSOR_INVALIDO";
      if (vencido) {
        reemplazarTodo.current = true;
        void inicio();
      }
      return vencido;
    },
    [inicio],
  );

  const cargarAnteriores = useCallback(() => {
    const { siguiente: cursor, fase } = actual.current;
    if (!cursor || fase !== "listo" || abierta.current?.enCurso.has("anteriores")) return;
    despachar({ tipo: "pidiendoMas" });
    void lanzar(
      "anteriores",
      async (conv, signal) => {
        const propio = ++turno.current;
        const pagina = await pedir<PaginaHilo>(`conversaciones/${conv}/hilo`, { consulta: new URLSearchParams({ cursor }), signal });
        signal.throwIfAborted();
        despachar({ tipo: "anteriores", pagina, cursor, turno: propio });
      },
      siCursorVencido,
    );
  }, [lanzar, siCursorVencido]);

  /** No hay ruta para un mensaje solo: se relee su página. */
  const traerMensaje = useCallback(
    (mensajeId: string): Promise<unknown> => {
      const clave = `mensaje:${mensajeId}`;
      const pagina = actual.current.paginas.get(clave);
      if (pagina === undefined) return traerInicio();
      // Varios de la misma página se juntan en una vuelta: se buscan todos.
      const tarea = `pagina:${pagina ?? ""}`;
      const buscados = abierta.current?.buscados.get(tarea) ?? new Set<string>();
      abierta.current?.buscados.set(tarea, buscados.add(clave));
      return lanzar(
        tarea,
        async (conv, signal) => {
          // Los que se pidan durante esta vuelta son de la que sigue.
          const faltan = new Set(buscados);
          buscados.clear();
          let cursor = pagina;
          for (let i = 0; i < PAGINAS_AL_RELEER; i++) {
            const propio = ++turno.current;
            const leida: PaginaHilo = await pedir<PaginaHilo>(`conversaciones/${conv}/hilo`, { consulta: cursor ? new URLSearchParams({ cursor }) : undefined, signal });
            signal.throwIfAborted();
            // Solo lo que ya estaba: lo nuevo entra por `refrescar`, que cuida que no queden huecos.
            despachar({ tipo: "items", items: leida.items.filter((x) => actual.current.paginas.has(claveDeItem(x))), cursor, turno: propio });
            leida.items.forEach((x) => faltan.delete(claveDeItem(x)));
            if (!leida.siguiente || !faltan.size) break;
            cursor = leida.siguiente;
          }
        },
        siCursorVencido,
      );
    },
    [lanzar, traerInicio, siCursorVencido],
  );
  /** Vuelve a leer un mensaje: su estado, o un adjunto con el enlace vencido. */
  const releer = useCallback((mensajeId: string) => void traerMensaje(mensajeId), [traerMensaje]);
  /** Lo que pide el tiempo real: un mensaje, o lo último y el detalle. Termina con el error, si falló. */
  const ponerAlDia = useCallback((mensajeId?: string) => (mensajeId ? traerMensaje(mensajeId) : traerInicio()), [traerMensaje, traerInicio]);

  /** Dejó de verse: se cierra sin preguntar, y lo que venía en camino ya no la muestra. */
  const ocultar = useCallback(() => {
    const sesion = abierta.current;
    if (!sesion) return;
    sesion.control.abort();
    abierta.current = { id: sesion.id, control: new AbortController(), enCurso: new Map(), buscados: new Map() };
    despachar({ tipo: "fallo", error: new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "") });
  }, []);

  /** Algo que acaba de responder la API (un envío, una nota): se ve sin esperar la relectura. */
  const agregar = useCallback((item: ItemConFecha) => {
    if (item.conversacion_id !== actual.current.id) return;
    despachar({ tipo: "items", items: [item], turno: ++turno.current });
  }, []);

  // Entre que cambia el `id` y corre el efecto, lo cargado es de otra conversación: no se muestra.
  const { detalle, items, fase, error, codigo, sesionVencida, caida, siguiente, leidoHasta, noDisponible } = estado.id === id ? estado : vacio(id);
  return { detalle, items, fase, error, codigo, sesionVencida, caida, siguiente, leidoHasta, noDisponible, cargarAnteriores, refrescar, releer, ponerAlDia, agregar, ocultar };
}

export type Conversacion = ReturnType<typeof useConversacion>;
