/** El estado de la lista de la bandeja: un reductor puro y los hooks que la traen de la API. Lo usan componentes de cliente. */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { formatearFecha } from "../formato";
import { pedir } from "./cliente";
import { ErrorBandeja, fallaDe, mensajeDeError, type Falla } from "./errores";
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
  /** Lo último falló del lado de la API. */
  caida?: Falla;
  seleccion: ReadonlySet<string>;
  /** Cada fila marcada tal como se veía al marcarla: es lo que viaja en `vistos`. */
  vistos: ReadonlyMap<string, FilaBandeja>;
  /** Las marcadas cuyo `vistos` se reemplaza con la próxima recarga (ya se contó que cambiaron). */
  porRenovar?: readonly string[];
  /** El orden nuevo que trajo una recarga mientras la lista tenía que quedarse quieta: entra con «acomodar». */
  enEspera?: FilaBandeja[];
  /** La consulta a la que pertenece lo cargado. */
  clave?: string;
};

export type AccionLista =
  | { tipo: "reiniciar"; clave?: string }
  /** `reemplazar`: la primera página o una recarga; si no, se agrega al final. */
  | { tipo: "pagina"; pagina: PaginaBandeja; reemplazar?: boolean; /** Las filas se actualizan sin cambiar de lugar. */ quieta?: boolean }
  | { tipo: "acomodar" }
  | { tipo: "fallo"; error: unknown }
  | { tipo: "pidiendoMas" }
  /** Actualiza una fila que ya está; las nuevas entran al recargar. */
  | { tipo: "fila"; fila: FilaBandeja }
  | { tipo: "quitar"; id: string }
  | { tipo: "seleccionar"; id: string }
  | { tipo: "marcar"; ids: string[] }
  | { tipo: "desmarcar"; ids: string[] }
  | { tipo: "renovar"; ids: string[] }
  | { tipo: "limpiarSeleccion" };

/** El tope de una acción masiva en la API. */
export const TOPE_SELECCION = 100;

export const LISTA_VACIA: EstadoLista = { items: [], siguiente: null, parcial: false, fase: "cargando", seleccion: new Set(), vistos: new Map() };

/** Sin ids repetidos: el dato nuevo queda en el lugar del viejo. */
const sinRepetir = (filas: FilaBandeja[]) => [...new Map(filas.map((f) => [f.id, f])).values()];

/** La que no cambió sigue siendo el mismo objeto: su fila no se vuelve a dibujar. */
function conservar(antes: FilaBandeja[], nuevas: FilaBandeja[]): FilaBandeja[] {
  const porId = new Map(antes.map((f) => [f.id, f]));
  return nuevas.map((f) => {
    const previa = porId.get(f.id);
    return previa && JSON.stringify(previa) === JSON.stringify(f) ? previa : f;
  });
}

/** Lo que queda esperando, si es que cambia algo de lo que se ve. */
const porAcomodar = (aLaVista: FilaBandeja[], nuevas: FilaBandeja[] | undefined) =>
  nuevas && (nuevas.length !== aLaVista.length || nuevas.some((f, i) => f.id !== aLaVista[i].id)) ? nuevas : undefined;

function mezclar(e: EstadoLista, filas: FilaBandeja[], { reemplazar, quieta }: { reemplazar?: boolean; quieta?: boolean }): Pick<EstadoLista, "items" | "enEspera"> {
  if (!reemplazar) return { items: sinRepetir([...e.items, ...filas]), enEspera: e.enEspera && sinRepetir([...e.enEspera, ...filas]) };
  const nuevas = conservar(e.items, sinRepetir(filas));
  if (!quieta || !e.items.length) return { items: sinMover(e.items, nuevas, e.seleccion), enEspera: undefined };
  const porId = new Map(nuevas.map((f) => [f.id, f]));
  const items = e.items.map((f) => porId.get(f.id) ?? f);
  return { items, enEspera: porAcomodar(items, nuevas) };
}

/** Las marcadas se quedan donde estaban, aunque la recarga las haya movido o ya no las traiga. */
function sinMover(antes: FilaBandeja[], nuevas: FilaBandeja[], marcadas: ReadonlySet<string>): FilaBandeja[] {
  const fijas = antes.flatMap((fila, lugar) => (marcadas.has(fila.id) ? [{ fila, lugar }] : []));
  if (!fijas.length) return nuevas;
  const porId = new Map(nuevas.map((f) => [f.id, f]));
  const quietas = new Set(fijas.map((f) => f.fila.id));
  const salida = nuevas.filter((f) => !quietas.has(f.id));
  for (const { fila, lugar } of fijas) salida.splice(lugar, 0, porId.get(fila.id) ?? fila);
  return salida;
}

function marcar(e: EstadoLista, ids: string[]): EstadoLista {
  const seleccion = new Set(e.seleccion);
  const vistos = new Map(e.vistos);
  for (const id of ids) {
    const fila = e.items.find((f) => f.id === id);
    if (!fila || seleccion.has(id) || seleccion.size >= TOPE_SELECCION) continue;
    seleccion.add(id);
    vistos.set(id, fila);
  }
  return { ...e, seleccion, vistos };
}

function desmarcar(e: EstadoLista, ids: string[]): EstadoLista {
  const seleccion = new Set(e.seleccion);
  const vistos = new Map(e.vistos);
  for (const id of ids) {
    seleccion.delete(id);
    vistos.delete(id);
  }
  return { ...e, seleccion, vistos };
}

export function reducirLista(e: EstadoLista, a: AccionLista): EstadoLista {
  switch (a.tipo) {
    case "reiniciar":
      // Volver a traer la misma consulta no suelta lo marcado.
      return a.clave !== undefined && a.clave === e.clave
        ? { ...LISTA_VACIA, clave: a.clave, seleccion: e.seleccion, vistos: e.vistos }
        : { ...LISTA_VACIA, clave: a.clave };
    case "pidiendoMas":
      return { ...e, fase: "cargandoMas", error: undefined, codigo: undefined };
    case "pagina": {
      const { items, siguiente, parcial } = a.pagina;
      const vistos = new Map(e.vistos);
      if (a.reemplazar) {
        for (const fila of items) if (e.porRenovar?.includes(fila.id) && vistos.has(fila.id)) vistos.set(fila.id, fila);
      }
      return {
        ...mezclar(e, items, a),
        siguiente,
        parcial,
        fase: "listo",
        seleccion: e.seleccion,
        vistos,
        porRenovar: a.reemplazar ? undefined : e.porRenovar,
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
        caida: fallaDe(a.error),
      };
    }
    case "fila":
      return { ...e, items: e.items.map((f) => (f.id === a.fila.id ? a.fila : f)), enEspera: e.enEspera?.map((f) => (f.id === a.fila.id ? a.fila : f)) };
    case "quitar": {
      const items = e.items.filter((f) => f.id !== a.id);
      return { ...desmarcar(e, [a.id]), items, enEspera: porAcomodar(items, e.enEspera?.filter((f) => f.id !== a.id)) };
    }
    case "acomodar":
      return e.enEspera ? { ...e, items: sinMover(e.items, e.enEspera, e.seleccion), enEspera: undefined } : e;
    case "seleccionar":
      return e.seleccion.has(a.id) ? desmarcar(e, [a.id]) : marcar(e, [a.id]);
    case "marcar":
      return marcar(e, a.ids);
    case "desmarcar":
      return desmarcar(e, a.ids);
    case "renovar":
      return { ...e, porRenovar: a.ids };
    case "limpiarSeleccion":
      return { ...e, seleccion: new Set(), vistos: new Map() };
  }
}

/** El pedido que reemplazó a uno cortado; ninguno si se cortó porque la pantalla se fue. */
const relevo = (otro: { control: AbortController; promesa: Promise<unknown> } | null) => (otro?.control.signal.aborted === false ? otro.promesa : undefined);

const esAborto = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";

/** `activa`: con el tablero a la vista la lista no se pide. */
export function useListaBandeja(url: EstadoUrl, activa = true) {
  // La conversación abierta no entra en la consulta: abrirla no recarga la lista.
  const clave = consultaDeLista(url).toString();
  const [estado, despachar] = useReducer(reducirLista, LISTA_VACIA);
  const actual = useRef(estado);
  // Antes de pintar: un clic apenas aparece el botón ya encuentra lo que se ve.
  useLayoutEffect(() => {
    actual.current = estado;
  });
  /** La consulta vigente. La leen los pedidos: un callback guardado de un dibujo anterior no puede pedir la consulta vieja. */
  const vigente = useRef(clave);
  /** El pedido en curso. Uno nuevo aborta al anterior, y lo abortado nunca se despacha. */
  const enCurso = useRef<{ control: AbortController; fin: boolean; promesa: Promise<unknown> } | null>(null);
  /** Lo último que trajo la API, sin esperar al dibujo: cuántas filas y con qué cursor se sigue. */
  const traido = useRef<{ filas: number; siguiente: string | null }>({ filas: 0, siguiente: null });

  /** Termina con el error, si falló. Si otro pedido lo reemplazó, vale cómo termine ese. */
  const lanzar = useCallback((hacer: (signal: AbortSignal) => Promise<void>, alFallar?: (e: unknown) => boolean): Promise<unknown> => {
    enCurso.current?.control.abort();
    const propio = { control: new AbortController(), fin: false, promesa: Promise.resolve() as Promise<unknown> };
    enCurso.current = propio;
    const { signal } = propio.control;
    propio.promesa = hacer(signal)
      .catch((error: unknown) => {
        if (signal.aborted) return relevo(enCurso.current);
        if (esAborto(error) || alFallar?.(error)) return undefined;
        despachar({ tipo: "fallo", error });
        return error;
      })
      .finally(() => {
        propio.fin = true;
      });
    return propio.promesa;
  }, []);

  /** Lo que haya en curso, para esperarlo. Se mira de nuevo al despertar: otro que también esperaba pudo empezar algo. */
  const ocupado = () => (enCurso.current?.fin === false ? enCurso.current.promesa : null);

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
    traido.current = { filas: 0, siguiente: null };
    void lanzar(async (signal) => {
      const pagina = await traer(signal);
      traido.current = { filas: pagina.items.length, siguiente: pagina.siguiente };
      despachar({ tipo: "pagina", pagina, reemplazar: true });
    });
  }, [lanzar, traer]);

  useEffect(() => {
    vigente.current = clave;
    if (!activa) return;
    desdeElPrincipio();
    return () => enCurso.current?.control.abort();
  }, [clave, activa, desdeElPrincipio]);

  /** Trae tantas filas como había y las cambia de una vez. */
  const retraer = useCallback(
    (quieta?: () => boolean) =>
      lanzar(async (signal) => {
        const { filas } = traido.current;
        let pagina = await traer(signal);
        const todas = [...pagina.items];
        while (pagina.siguiente && todas.length < filas) {
          pagina = await traer(signal, pagina.siguiente);
          todas.push(...pagina.items);
        }
        traido.current = { filas: todas.length, siguiente: pagina.siguiente };
        despachar({ tipo: "pagina", pagina: { ...pagina, items: todas }, reemplazar: true, quieta: quieta?.() });
      }),
    [lanzar, traer],
  );

  /** Sin esqueleto ni saltos. */
  const recargar = useCallback(() => {
    const { fase } = actual.current;
    if (fase === "cargando" || fase === "error") desdeElPrincipio();
    else void retraer();
  }, [desdeElPrincipio, retraer]);

  /**
   * La recarga del tiempo real: nadie la pidió, así que no corta lo que esté en curso ni vacía nada. `quieta` se pregunta al llegar
   * la respuesta: si la persona está sobre la lista, las filas no cambian de lugar. Termina con el error, si falló.
   */
  const ponerAlDia = useCallback(
    async (quieta?: () => boolean): Promise<unknown> => {
      const consulta = vigente.current;
      for (let previo = ocupado(); previo; previo = ocupado()) await previo;
      return vigente.current === consulta ? retraer(quieta) : undefined;
    },
    [retraer],
  );

  const esperandoMas = useRef(false);
  const seguir = useCallback(async () => {
    if (!actual.current.siguiente || actual.current.fase !== "listo" || esperandoMas.current) return;
    // Con una recarga silenciosa en curso, se sigue desde donde termine.
    const consulta = vigente.current;
    esperandoMas.current = true;
    for (let previo = ocupado(); previo; previo = ocupado()) await previo;
    esperandoMas.current = false;
    if (vigente.current !== consulta) return;
    const { siguiente, filas } = traido.current;
    if (!siguiente) return;
    despachar({ tipo: "pidiendoMas" });
    await lanzar(
      async (signal) => {
        const pagina = await traer(signal, siguiente);
        traido.current = { filas: filas + pagina.items.length, siguiente: pagina.siguiente };
        despachar({ tipo: "pagina", pagina });
      },
      (error) => {
        const vencido = error instanceof ErrorBandeja && error.codigo === "CURSOR_INVALIDO";
        // Con filas marcadas se rehace sin vaciar la lista.
        if (vencido) (actual.current.seleccion.size ? recargar : desdeElPrincipio)();
        return vencido;
      },
    );
  }, [lanzar, traer, desdeElPrincipio, recargar]);
  const cargarMas = useCallback(() => void seguir(), [seguir]);

  // Entre que cambia la URL y corre el efecto, lo cargado es de otra consulta: no se muestra.
  return { estado: estado.clave === clave ? estado : LISTA_VACIA, despachar, cargarMas, recargar, ponerAlDia };
}

const REPASO_CONTADORES_MS = 60_000;

/** `recargar` termina con el error, si falló. */
export function useContadores(): { contadores: ContadoresBandeja | null; recargar(): Promise<unknown> } {
  const [contadores, setContadores] = useState<ContadoresBandeja | null>(null);
  const enCurso = useRef<{ control: AbortController; promesa: Promise<unknown> } | null>(null);
  const fallo = useRef(false);
  const recargar = useCallback((): Promise<unknown> => {
    enCurso.current?.control.abort();
    const control = new AbortController();
    const promesa = pedir<ContadoresBandeja>("contadores", { signal: control.signal }).then(
      (c) => {
        if (control.signal.aborted) return relevo(enCurso.current);
        fallo.current = false;
        setContadores(c);
      },
      // Sin contadores nuevos quedan los últimos; la sesión vencida la dice la lista.
      (error: unknown) => {
        if (control.signal.aborted) return relevo(enCurso.current);
        fallo.current = true;
        return error;
      },
    );
    enCurso.current = { control, promesa };
    return promesa;
  }, []);
  useEffect(() => {
    void recargar();
    // Que un canal se caiga o se arregle no llega como evento: es de la empresa, no de una conversación. Si la última lectura falló no
    // insiste: de recuperarse se ocupa el tiempo real.
    const cada = setInterval(() => document.visibilityState === "visible" && !fallo.current && void recargar(), REPASO_CONTADORES_MS);
    return () => {
      clearInterval(cada);
      enCurso.current?.control.abort();
    };
  }, [recargar]);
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
