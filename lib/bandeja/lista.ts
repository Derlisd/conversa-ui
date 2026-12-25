/** El estado de la lista de la bandeja: un reductor puro y los hooks que la traen de la API. Lo usan componentes de cliente. */
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { formatearFecha } from "../formato";
import { pedir } from "./cliente";
import { ErrorBandeja, mensajeDeError } from "./errores";
import type { Tono } from "@/components/ui/tonos";
import type { ContadoresBandeja, FilaBandeja, MotivoPrioridad, PaginaBandeja } from "./tipos";
import { consultaDeLista, type EstadoUrl } from "./url";

export type EstadoLista = {
  items: FilaBandeja[];
  siguiente: string | null;
  parcial: boolean;
  fase: "cargando" | "listo" | "error" | "cargandoMas";
  error?: string;
  /** El `codigo` del último error. */
  codigo?: string | null;
  /** Se muestra «Tu sesión venció», nunca una lista vacía. */
  sesionVencida?: boolean;
  seleccion: ReadonlySet<string>;
  /** La consulta a la que pertenece lo cargado. */
  clave?: string;
};

export type AccionLista =
  | { tipo: "reiniciar"; clave?: string }
  /** `reemplazar`: la primera página o una recarga; si no, se agrega al final. */
  | { tipo: "pagina"; pagina: PaginaBandeja; reemplazar?: boolean }
  | { tipo: "fallo"; error: unknown }
  | { tipo: "pidiendoMas" }
  /** Actualiza una fila que ya está; las nuevas entran al recargar. */
  | { tipo: "fila"; fila: FilaBandeja }
  | { tipo: "quitar"; id: string }
  | { tipo: "seleccionar"; id: string }
  | { tipo: "limpiarSeleccion" };

export const LISTA_VACIA: EstadoLista = { items: [], siguiente: null, parcial: false, fase: "cargando", seleccion: new Set() };

/** Sin ids repetidos: el dato nuevo queda en el lugar del viejo. */
const sinRepetir = (filas: FilaBandeja[]) => [...new Map(filas.map((f) => [f.id, f])).values()];

export function reducirLista(e: EstadoLista, a: AccionLista): EstadoLista {
  switch (a.tipo) {
    case "reiniciar":
      return { ...LISTA_VACIA, clave: a.clave };
    case "pidiendoMas":
      return { ...e, fase: "cargandoMas", error: undefined, codigo: undefined };
    case "pagina": {
      const { items, siguiente, parcial } = a.pagina;
      return {
        items: sinRepetir(a.reemplazar ? items : [...e.items, ...items]),
        siguiente,
        parcial,
        fase: "listo",
        seleccion: e.seleccion,
        clave: e.clave,
      };
    }
    case "fallo": {
      const error = a.error instanceof ErrorBandeja ? a.error : null;
      return {
        ...e,
        fase: e.items.length || e.fase === "cargandoMas" ? "listo" : "error",
        error: mensajeDeError(a.error),
        codigo: error?.codigo,
        sesionVencida: error?.status === 401,
      };
    }
    case "fila":
      return { ...e, items: e.items.map((f) => (f.id === a.fila.id ? a.fila : f)) };
    case "quitar": {
      const seleccion = new Set(e.seleccion);
      seleccion.delete(a.id);
      return { ...e, items: e.items.filter((f) => f.id !== a.id), seleccion };
    }
    case "seleccionar": {
      const seleccion = new Set(e.seleccion);
      if (!seleccion.delete(a.id)) seleccion.add(a.id);
      return { ...e, seleccion };
    }
    case "limpiarSeleccion":
      return { ...e, seleccion: new Set() };
  }
}

const esAborto = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";

export function useListaBandeja(url: EstadoUrl) {
  // La conversación abierta no entra en la consulta: abrirla no recarga la lista.
  const clave = consultaDeLista(url).toString();
  const [estado, despachar] = useReducer(reducirLista, LISTA_VACIA);
  const actual = useRef(estado);
  useEffect(() => {
    actual.current = estado;
  });
  /** La consulta vigente. La leen los pedidos: un callback guardado de un dibujo anterior no puede pedir la consulta vieja. */
  const vigente = useRef(clave);
  /** El pedido en curso. Uno nuevo aborta al anterior, y lo abortado nunca se despacha. */
  const enCurso = useRef<{ control: AbortController; fin: boolean } | null>(null);

  const lanzar = useCallback((hacer: (signal: AbortSignal) => Promise<void>, alFallar?: (e: unknown) => boolean) => {
    enCurso.current?.control.abort();
    const propio = { control: new AbortController(), fin: false };
    enCurso.current = propio;
    const { signal } = propio.control;
    hacer(signal)
      .catch((error: unknown) => {
        if (!signal.aborted && !esAborto(error) && !alFallar?.(error)) despachar({ tipo: "fallo", error });
      })
      .finally(() => {
        propio.fin = true;
      });
  }, []);

  const traer = useCallback(
    async (signal: AbortSignal, cursor?: string) => {
      const consulta = new URLSearchParams(vigente.current);
      if (cursor) consulta.set("cursor", cursor);
      const pagina = await pedir<PaginaBandeja>("conversaciones", { consulta, signal });
      // La respuesta vieja que llega tarde no entra, aunque el pedido no se haya cortado a tiempo.
      signal.throwIfAborted();
      return pagina;
    },
    [],
  );

  const desdeElPrincipio = useCallback(() => {
    despachar({ tipo: "reiniciar", clave: vigente.current });
    lanzar(async (signal) => despachar({ tipo: "pagina", pagina: await traer(signal), reemplazar: true }));
  }, [lanzar, traer]);

  useEffect(() => {
    vigente.current = clave;
    desdeElPrincipio();
    return () => enCurso.current?.control.abort();
  }, [clave, desdeElPrincipio]);

  const cargarMas = useCallback(() => {
    const { siguiente, fase } = actual.current;
    if (!siguiente || fase !== "listo" || (enCurso.current && !enCurso.current.fin)) return;
    despachar({ tipo: "pidiendoMas" });
    lanzar(
      async (signal) => despachar({ tipo: "pagina", pagina: await traer(signal, siguiente) }),
      (error) => {
        const vencido = error instanceof ErrorBandeja && error.codigo === "CURSOR_INVALIDO";
        if (vencido) desdeElPrincipio();
        return vencido;
      },
    );
  }, [lanzar, traer, desdeElPrincipio]);

  /** Sin esqueleto ni saltos: trae tantas filas como había y las cambia de una vez. */
  const recargar = useCallback(() => {
    const { items, fase } = actual.current;
    if (fase === "cargando" || fase === "error") return desdeElPrincipio();
    lanzar(async (signal) => {
      let pagina = await traer(signal);
      const todas = [...pagina.items];
      while (pagina.siguiente && todas.length < items.length) {
        pagina = await traer(signal, pagina.siguiente);
        todas.push(...pagina.items);
      }
      despachar({ tipo: "pagina", pagina: { ...pagina, items: todas }, reemplazar: true });
    });
  }, [lanzar, traer, desdeElPrincipio]);

  // Entre que cambia la URL y corre el efecto, lo cargado es de otra consulta: no se muestra.
  return { estado: estado.clave === clave ? estado : LISTA_VACIA, despachar, cargarMas, recargar };
}

export function useContadores(): { contadores: ContadoresBandeja | null; recargar(): void } {
  const [contadores, setContadores] = useState<ContadoresBandeja | null>(null);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    pedir<ContadoresBandeja>("contadores", { signal: control.signal }).then(
      (c) => !control.signal.aborted && setContadores(c),
      // Sin contadores nuevos quedan los últimos; la sesión vencida la dice la lista.
      () => undefined,
    );
    return () => control.abort();
  }, [vez]);
  const recargar = useCallback(() => setVez((v) => v + 1), []);
  return { contadores, recargar };
}

export function tiempoRelativo(iso: string, ahora: number): string {
  const fecha = Date.parse(iso);
  if (Number.isNaN(fecha)) return "";
  const minutos = Math.floor((ahora - fecha) / 60_000);
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `${minutos} min`;
  if (minutos < 24 * 60) return `${Math.floor(minutos / 60)} h`;
  if (minutos < 7 * 24 * 60) return `${Math.floor(minutos / (24 * 60))} d`;
  const texto = formatearFecha(iso);
  return texto.endsWith(formatearFecha(new Date(ahora).toISOString()).slice(-4)) ? texto.slice(0, -5) : texto;
}

const TONOS: Record<MotivoPrioridad, Tono> = { SLA_VENCIDO: "bad", VENTANA_POR_VENCER: "warn", MONTO: "info", INTENCION: "info", ESPERANDO: "neutro" };
export const tonoDePrioridad = (motivo: MotivoPrioridad | null): Tono => (motivo ? TONOS[motivo] : "neutro");
