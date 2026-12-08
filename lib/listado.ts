/**
 * El estado de un listado paginado en el servidor, que vive en la URL (`?q=&pagina=&orden=&dir=&<filtro>=`) para que se
 * pueda compartir, recargar y volver atrás. Sin `server-only`: lo usan las pantallas (servidor) y la barra (cliente).
 *
 * Contrato de la API (spec consola-operable): query `q`, `pagina` (>=1), `tamanio` (1-100), `orden`, `dir`;
 * respuesta `{ items, total, pagina, tamanio }`.
 */

export type DireccionLista = "asc" | "desc";

export type Consulta = {
  q: string;
  pagina: number;
  tamanio: number;
  orden?: string;
  dir: DireccionLista;
  /** Sólo los filtros con valor válido; la ausencia es "todos". */
  filtros: Record<string, string>;
};

export type Pagina<T> = { items: T[]; total: number; pagina: number; tamanio: number };

export type ConfigListado = {
  /** Campos por los que la API deja ordenar. */
  ordenes?: readonly string[];
  ordenDefecto?: { orden: string; dir: DireccionLista };
  /** Filtro -> valores aceptados. Un valor fuera de la lista se ignora (no llega a la API). */
  filtros?: Record<string, readonly string[]>;
  /** Filtros de valor libre (una persona, una fecha): se aceptan sólo si el valor cumple la expresión. */
  filtrosLibres?: Record<string, RegExp>;
  tamanioDefecto?: number;
};

export const TAMANIOS = [20, 50, 100] as const;
export const TAMANIO_DEFECTO = 20;
const Q_MAX = 100;

type ParametrosCrudos = Record<string, string | string[] | undefined>;

const primero = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** Lee y sanea los parámetros de la URL: nada que no sea válido llega a la API ni a la pantalla. */
export function leerConsulta(crudos: ParametrosCrudos, config: ConfigListado = {}): Consulta {
  const defecto = config.tamanioDefecto ?? TAMANIO_DEFECTO;
  const q = (primero(crudos.q) ?? "").trim().slice(0, Q_MAX);
  const paginaCruda = primero(crudos.pagina) ?? "";
  const pagina = /^\d{1,5}$/.test(paginaCruda) && Number(paginaCruda) >= 1 ? Number(paginaCruda) : 1;
  const tamanioCrudo = primero(crudos.tamanio) ?? "";
  const tamanio = /^\d{1,3}$/.test(tamanioCrudo) && Number(tamanioCrudo) >= 1 && Number(tamanioCrudo) <= 100 ? Number(tamanioCrudo) : defecto;
  const ordenCrudo = primero(crudos.orden);
  const orden = ordenCrudo && config.ordenes?.includes(ordenCrudo) ? ordenCrudo : undefined;
  const dirCruda = primero(crudos.dir);
  const filtros: Record<string, string> = {};
  for (const [nombre, validos] of Object.entries(config.filtros ?? {})) {
    const valor = primero(crudos[nombre]);
    if (valor !== undefined && validos.includes(valor)) filtros[nombre] = valor;
  }
  for (const [nombre, patron] of Object.entries(config.filtrosLibres ?? {})) {
    const valor = primero(crudos[nombre]);
    if (valor !== undefined && patron.test(valor)) filtros[nombre] = valor;
  }
  if (orden) return { q, pagina, tamanio, orden, dir: dirCruda === "desc" ? "desc" : "asc", filtros };
  const porDefecto = config.ordenDefecto;
  return { q, pagina, tamanio, ...(porDefecto ? { orden: porDefecto.orden, dir: porDefecto.dir } : { dir: "asc" as const }), filtros } as Consulta;
}

/** La query para la API (sin los vacíos). */
export function consultaParaApi(c: Consulta): URLSearchParams {
  const p = new URLSearchParams({ pagina: String(c.pagina), tamanio: String(c.tamanio) });
  if (c.q) p.set("q", c.q);
  if (c.orden) {
    p.set("orden", c.orden);
    p.set("dir", c.dir);
  }
  for (const [k, v] of Object.entries(c.filtros)) p.set(k, v);
  return p;
}

export type CambioConsulta = Partial<Omit<Consulta, "filtros">> & { filtros?: Record<string, string | undefined> };

/**
 * El href de la lista tras un cambio. Cambiar la búsqueda, un filtro, el orden o el tamaño vuelve a la página 1;
 * sólo `pagina` explícita mueve de página. Los valores por defecto no ensucian la URL.
 */
export function hrefDeListado(ruta: string, actual: Consulta, cambio: CambioConsulta, config: ConfigListado = {}): string {
  const filtros: Record<string, string> = { ...actual.filtros };
  for (const [k, v] of Object.entries(cambio.filtros ?? {})) {
    if (v === undefined || v === "") delete filtros[k];
    else filtros[k] = v;
  }
  const siguiente: Consulta = {
    q: cambio.q ?? actual.q,
    pagina: cambio.pagina ?? 1,
    tamanio: cambio.tamanio ?? actual.tamanio,
    orden: "orden" in cambio ? cambio.orden : actual.orden,
    dir: cambio.dir ?? actual.dir,
    filtros,
  };
  const p = new URLSearchParams();
  if (siguiente.q.trim()) p.set("q", siguiente.q.trim());
  if (siguiente.pagina > 1) p.set("pagina", String(siguiente.pagina));
  if (siguiente.tamanio !== (config.tamanioDefecto ?? TAMANIO_DEFECTO)) p.set("tamanio", String(siguiente.tamanio));
  const d = config.ordenDefecto;
  if (siguiente.orden && !(d && d.orden === siguiente.orden && d.dir === siguiente.dir)) {
    p.set("orden", siguiente.orden);
    p.set("dir", siguiente.dir);
  }
  for (const [k, v] of Object.entries(filtros)) p.set(k, v);
  const qs = p.toString();
  return qs ? `${ruta}?${qs}` : ruta;
}

export const totalDePaginas = (total: number, tamanio: number): number => Math.max(1, Math.ceil(total / Math.max(1, tamanio)));

export const hayBusqueda = (c: Consulta): boolean => c.q !== "" || Object.keys(c.filtros).length > 0;

/**
 * Normaliza lo que contesta un endpoint compatible hacia atrás: el sobre `{items,total,...}` tal cual, o el arreglo
 * completo (la API vieja, sin paginar), que se recorta acá.
 */
export function comoPagina<T>(respuesta: Pagina<T> | T[], c: Consulta): Pagina<T> {
  if (Array.isArray(respuesta)) {
    const desde = (c.pagina - 1) * c.tamanio;
    return { items: respuesta.slice(desde, desde + c.tamanio), total: respuesta.length, pagina: c.pagina, tamanio: c.tamanio };
  }
  return respuesta;
}
