/** La conversación abierta y los filtros viven en la URL. Funciones puras; lo que no vale se ignora. */
import type { FiltrosBandeja, OrdenLista, Pestania } from "./tipos";

export type EstadoUrl = { pestania: Pestania; vista: string | null; orden: OrdenLista; filtros: FiltrosBandeja; conversacion: string | null; /** Solo en el tablero; la lista no lo lleva. */ modo?: "tablero" };

const PESTANIAS: readonly Pestania[] = ["mias", "sin_asignar", "equipo", "todas", "bot", "pospuestas", "cerradas"];
const ORDENES: readonly OrdenLista[] = ["prioridad", "antiguas", "recientes"];
const ESTADOS = ["ABIERTA", "BOT", "HUMANO", "CERRADA"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Fecha sola, o fecha y hora con zona (lo mismo que acepta la API). */
const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2}))?$/;
export const TAMANIO = 30;

type Lector = (v: string) => unknown;
const unoDe =
  (opciones: readonly string[]): Lector =>
  (v) =>
    opciones.includes(v) ? v : undefined;
const uuid: Lector = (v) => (UUID.test(v) ? v : undefined);
const booleano: Lector = (v) => (v === "true" ? true : v === "false" ? false : undefined);
const fecha: Lector = (v) => {
  const m = FECHA_ISO.exec(v);
  if (!m || Number.isNaN(Date.parse(v))) return undefined;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // El mismo rango que la API, y sin fechas que no existen: `Date` corre el 30 de febrero a marzo en vez de rechazarlo.
  return anio >= 1970 && anio <= 9000 && new Date(Date.UTC(anio, mes - 1, dia)).getUTCDate() === dia ? v : undefined;
};
const texto: Lector = (v) => {
  const t = v.trim();
  return t.length >= 1 && t.length <= 100 && !t.includes("\0") ? t : undefined;
};

/** `maximo`: el filtro admite varios valores (parámetro repetido). */
const FILTROS: Record<keyof FiltrosBandeja, { leer: Lector; maximo?: number }> = {
  estado: { leer: unoDe(ESTADOS), maximo: ESTADOS.length },
  asignado: { leer: (v) => (v === "yo" || v === "nadie" ? v : uuid(v)) },
  equipo_id: { leer: uuid },
  canal_id: { leer: uuid },
  etiqueta_ids: { leer: uuid, maximo: 50 },
  sin_responder: { leer: booleano },
  ventana: { leer: unoDe(["abierta", "por_vencer", "cerrada"]) },
  con_carrito: { leer: booleano },
  con_descuento_pendiente: { leer: booleano },
  sla: { leer: unoDe(["vencido", "por_vencer"]) },
  desde: { leer: fecha },
  hasta: { leer: fecha },
  q: { leer: texto },
};

const ordenPorDefecto = (p: Pestania): OrdenLista => (p === "cerradas" ? "recientes" : "prioridad");
/** Las cerradas no tienen prioridad: la API responde `ORDEN_INVALIDO`. */
const ordenValido = (p: Pestania, orden: OrdenLista): OrdenLista => (p === "cerradas" && orden === "prioridad" ? "recientes" : orden);

export function leerUrl(p: URLSearchParams): EstadoUrl {
  const pestania = PESTANIAS.find((x) => x === p.get("p")) ?? "mias";
  const orden = ORDENES.find((x) => x === p.get("orden")) ?? ordenPorDefecto(pestania);
  const filtros: Record<string, unknown> = {};
  for (const [campo, { leer, maximo }] of Object.entries(FILTROS)) {
    const leidos = p.getAll(campo).map(leer).filter((v) => v !== undefined);
    if (leidos.length) filtros[campo] = maximo ? [...new Set(leidos)].slice(0, maximo) : leidos[0];
  }
  const id = (clave: string) => {
    const v = p.get(clave);
    return v && UUID.test(v) ? v : null;
  };
  const estado: EstadoUrl = { pestania, vista: id("vista"), orden: ordenValido(pestania, orden), filtros: filtros as FiltrosBandeja, conversacion: id("c") };
  return p.get("modo") === "tablero" ? { ...estado, modo: "tablero" } : estado;
}

function ponerFiltros(q: URLSearchParams, filtros: FiltrosBandeja) {
  for (const campo of Object.keys(FILTROS) as (keyof FiltrosBandeja)[]) {
    const valor = filtros[campo];
    if (valor === undefined || valor === "") continue;
    for (const v of Array.isArray(valor) ? valor : [valor]) q.append(campo, String(v));
  }
}

/** La ruta completa (`/bandeja…`), lista para `history.pushState`: nunca vacía, que dejaría la URL anterior. */
export function escribirUrl(e: EstadoUrl): string {
  const q = new URLSearchParams();
  if (e.modo) q.set("modo", e.modo);
  if (e.pestania !== "mias") q.set("p", e.pestania);
  if (e.vista) q.set("vista", e.vista);
  if (e.orden !== ordenPorDefecto(e.pestania)) q.set("orden", e.orden);
  ponerFiltros(q, e.filtros);
  if (e.conversacion) q.set("c", e.conversacion);
  const query = q.toString();
  return query ? `/bandeja?${query}` : "/bandeja";
}

/** La query de `GET conversaciones`. */
export function consultaDeLista(e: EstadoUrl, cursor?: string): URLSearchParams {
  const q = new URLSearchParams({ pestania: e.pestania });
  if (e.vista) q.set("vista_id", e.vista);
  q.set("orden", ordenValido(e.pestania, e.orden));
  if (cursor) q.set("cursor", cursor);
  q.set("tamanio", String(TAMANIO));
  ponerFiltros(q, e.filtros);
  return q;
}

/** La query de `GET tablero`: los mismos filtros que la lista, sin `estado` (lo que se ve lo deciden las columnas). */
export function consultaDeTablero(filtros: FiltrosBandeja): URLSearchParams {
  const q = new URLSearchParams();
  ponerFiltros(q, { ...filtros, estado: undefined });
  return q;
}
