import { FILTROS_CONVERSACION, type FiltroConversacion } from "@/lib/ruteo-tipos";

export const RUTA_TABLERO = "/ruteo/tablero";
export const TAMANIOS_TABLERO = [20, 50, 100] as const;
export const ORDENES_PERSONAS = ["email", "recibidas", "mediana"] as const;
export type OrdenPersonas = (typeof ORDENES_PERSONAS)[number];

export type ConsultaTablero = {
  /** Días `AAAA-MM-DD` (hora de Paraguay). Vacío = últimos 30 días. */
  desde: string;
  hasta: string;
  usuario_id: string;
  equipo_id: string;
  area: string;
  /** Qué conversaciones lista la tabla de abajo. */
  filtro: FiltroConversacion | "";
  q: string;
  pagina: number;
  tamanio: number;
  /** La tabla de personas tiene su propia búsqueda, página y orden. */
  pq: string;
  ppagina: number;
  porden: OrdenPersonas;
  pdir: "asc" | "desc";
};

type Crudos = Record<string, string | string[] | undefined>;
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const AREA = /^[a-z][a-z0-9_]{0,23}$/;
const entero = (v: string, max: number) => (/^\d{1,5}$/.test(v) && Number(v) >= 1 ? Math.min(Number(v), max) : 1);

/** Lo que la URL puede traer, saneado: lo inválido se descarta (nunca llega a la API). */
export function leerConsultaTablero(crudos: Crudos): ConsultaTablero {
  const filtro = uno(crudos.filtro);
  const tamanio = Number(uno(crudos.tamanio));
  const porden = uno(crudos.porden);
  return {
    desde: FECHA.test(uno(crudos.desde)) ? uno(crudos.desde) : "",
    hasta: FECHA.test(uno(crudos.hasta)) ? uno(crudos.hasta) : "",
    usuario_id: UUID.test(uno(crudos.usuario_id)) ? uno(crudos.usuario_id) : "",
    equipo_id: UUID.test(uno(crudos.equipo_id)) ? uno(crudos.equipo_id) : "",
    area: AREA.test(uno(crudos.area)) ? uno(crudos.area) : "",
    filtro: (FILTROS_CONVERSACION as readonly string[]).includes(filtro) ? (filtro as FiltroConversacion) : "",
    q: uno(crudos.q).trim().slice(0, 100),
    pagina: entero(uno(crudos.pagina), 100000),
    tamanio: (TAMANIOS_TABLERO as readonly number[]).includes(tamanio) ? tamanio : TAMANIOS_TABLERO[0],
    pq: uno(crudos.pq).trim().slice(0, 100),
    ppagina: entero(uno(crudos.ppagina), 100000),
    porden: (ORDENES_PERSONAS as readonly string[]).includes(porden) ? (porden as OrdenPersonas) : "email",
    pdir: uno(crudos.pdir) === "desc" ? "desc" : "asc",
  };
}

const PREDETERMINADO: ConsultaTablero = leerConsultaTablero({});

/** La URL del tablero con un cambio: lo que vale su valor por defecto no se escribe. Cambiar un filtro vuelve a la primera página. */
export function urlTablero(actual: ConsultaTablero, cambio: Partial<ConsultaTablero>): string {
  const reinicia = Object.keys(cambio).some((k) => !["pagina", "ppagina"].includes(k));
  const c: ConsultaTablero = { ...actual, ...(reinicia ? { pagina: 1, ppagina: 1 } : {}), ...cambio };
  const p = new URLSearchParams();
  for (const k of Object.keys(PREDETERMINADO) as (keyof ConsultaTablero)[]) {
    if (c[k] !== PREDETERMINADO[k]) p.set(k, String(c[k]));
  }
  const s = p.toString();
  return s ? `${RUTA_TABLERO}?${s}` : RUTA_TABLERO;
}

const inicio = (f: string) => new Date(`${f}T00:00:00-03:00`).toISOString();
const fin = (f: string) => new Date(`${f}T23:59:59-03:00`).toISOString();

/** Los filtros comunes de los tres `GET tablero/*`. */
export function filtrosComunes(c: ConsultaTablero, conRango = true): URLSearchParams {
  const p = new URLSearchParams();
  if (c.usuario_id) p.set("usuario_id", c.usuario_id);
  if (c.equipo_id) p.set("equipo_id", c.equipo_id);
  if (c.area) p.set("area", c.area);
  if (conRango) {
    if (c.desde) p.set("desde", inicio(c.desde));
    if (c.hasta) p.set("hasta", fin(c.hasta));
  }
  return p;
}

export function queryPersonas(c: ConsultaTablero): URLSearchParams {
  const p = filtrosComunes(c);
  if (c.pq) p.set("q", c.pq);
  p.set("orden", c.porden);
  p.set("dir", c.pdir);
  p.set("pagina", String(c.ppagina));
  p.set("tamanio", "20");
  return p;
}

export function queryConversaciones(c: ConsultaTablero): URLSearchParams {
  const p = filtrosComunes(c);
  if (c.filtro) p.set("filtro", c.filtro);
  if (c.q) p.set("q", c.q);
  p.set("pagina", String(c.pagina));
  p.set("tamanio", String(c.tamanio));
  return p;
}
