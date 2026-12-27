/**
 * Costos de la empresa (B12): los tipos de lo que contesta `/v1/panel/costos…` y lo que no necesita el servidor
 * (la consulta de la URL, los meses y los nombres que se ven). Sin `server-only`: lo usan las pantallas y los componentes de
 * cliente. Las lecturas están en `costos-servidor.ts`.
 *
 * **Lo que la API NO da, esto no lo inventa:** la empresa no ve lo que le cuesta a Novasis, ni modelos ni tokens. Un campo
 * que no está acá no se pide.
 */

/** Un total en UNA moneda. `importe: null` es «sin dato» (nunca cero); `sin_dato` cuenta lo que falta. */
export type ImporteApi = { importe: string | null; moneda: string; sin_dato: number };

export type Habilidad =
  | "atencion" | "condiciones_comerciales" | "cuotas" | "descuento_especial" | "fotos" | "seguimiento" | "oportunidades"
  | "resumenes" | "copiloto" | "transcripcion" | "avisos_pedido" | "persona" | "api" | "externo";
export const HABILIDADES: readonly Habilidad[] = [
  "atencion", "condiciones_comerciales", "cuotas", "descuento_especial", "fotos", "seguimiento", "oportunidades",
  "resumenes", "copiloto", "transcripcion", "avisos_pedido", "persona", "api", "externo",
];
export type DestinoPago = "NOVASIS" | "META" | "PROVEEDOR_IA" | "PROVEEDOR_CANAL";
export type TipoAviso = "RESPUESTAS_INCLUIDAS" | "RESPUESTAS_EXTRA" | "CLAVE_PROPIA";

export type ResumenCostos = {
  mes: string;
  desde_cuando: string | null;
  plan: { incluidas: number | null; usadas: number; extra_usadas: number; tope_extra: number | null; precio_extra: ImporteApi | null };
  a_pagar: { a: DestinoPago; totales: ImporteApi[] }[];
  sin_conversacion: ImporteApi[];
  por_habilidad: {
    habilidad: Habilidad; respuestas: number; mensajes: number; totales: ImporteApi[]; incluido: boolean;
    habilidad_deducida: boolean; estimado: boolean;
  }[];
  gratis_meta: { canal_id: string; identificador: string; usados: number; incluidos: number | null; zona_supuesta: boolean }[];
  avisos: { tipo: TipoAviso; umbral: 80 | 100; desde: string }[];
};

export type FilaConversacion = {
  conversacion_id: string;
  /** `correo`: para los contactos de correo, que no tienen teléfono. */
  contacto: { nombre: string | null; telefono: string | null; correo?: string | null; usuario_red?: string | null };
  canal_tipo?: string | null;
  canal: string | null;
  ultima: string;
  respuestas: number;
  mensajes: number;
  incluidas: number;
  extra: number;
  totales: ImporteApi[];
};

export type RespuestaDeConversacion = {
  turno_id: string | null;
  mensaje_id: string | null;
  fecha: string;
  habilidad: Habilidad;
  mensajes: number;
  fotos: number;
  totales: ImporteApi[];
  incluido: boolean;
  habilidad_deducida: boolean;
  estimado: boolean;
};

export type AlAgotar = "DERIVAR" | "EXTRA";

/** Qué campo de los topes falló y lo que la persona había escrito (para no devolverlo a «Sin tope»). */
export type EstadoTopes = {
  error?: string;
  recargar?: boolean;
  hecho?: string;
  campo?: "al_agotar" | "extra" | "clave";
  valores?: { al_agotar?: string; tope_extra_empresa?: string; tope_clave_propia_usd?: string };
};

/** `25.0000` → «25»; `25.5000` → «25,50»; `0.0125` → «0,0125». Sin punto de miles ni ceros finales. */
export function textoTopeUsd(valor: string): string {
  const [e, f = ""] = valor.split(".");
  const frac = f.replace(/0+$/, "");
  return frac === "" ? e : `${e},${frac.padEnd(2, "0")}`;
}
export type TopesCostos = {
  al_agotar: AlAgotar;
  tope_extra_empresa: number | null;
  tope_clave_propia_usd: string | null;
  puede_extra: boolean;
  tope_extra_maximo: number | null;
};

/** La única forma en que la clave sale de la API: si está cargada y sus últimos 4 caracteres. */
export type EstadoClaveIa = {
  usa_clave_propia: boolean;
  terminada_en: string | null;
  estado: "ACTIVA" | "RECHAZADA" | null;
  motivo: "INVALIDA" | "SIN_SALDO" | null;
  probada_en: string | null;
};

export type Pagina<T> = { items: T[]; total: number; pagina: number; tamanio: number };

// ---- nombres que se ven ----------------------------------------------------------------------------------------------

export const ETIQUETA_DESTINO: Record<DestinoPago, string> = {
  NOVASIS: "Novasis Conecta",
  META: "Meta (mensajes de WhatsApp)",
  PROVEEDOR_IA: "Tu proveedor de IA (clave propia)",
  PROVEEDOR_CANAL: "El proveedor de tu canal",
};
export const DETALLE_DESTINO: Record<DestinoPago, string> = {
  NOVASIS: "Respuestas extra, después de agotar las incluidas en tu plan.",
  META: "Lo que Meta cobra por los mensajes de plantilla y de marketing de tus números.",
  PROVEEDOR_IA: "Lo que gastás con tu propia clave de IA. Se paga en tu cuenta del proveedor.",
  PROVEEDOR_CANAL: "Lo que cobra el proveedor de tu canal (por ejemplo, los SMS).",
};

const ETIQUETA_HABILIDAD: Record<Habilidad, string> = {
  atencion: "Atención",
  condiciones_comerciales: "Condiciones comerciales",
  cuotas: "Cuotas",
  descuento_especial: "Descuento especial",
  fotos: "Fotos de clientes",
  seguimiento: "Recordatorios",
  oportunidades: "Oportunidades",
  resumenes: "Resúmenes",
  copiloto: "Copiloto",
  transcripcion: "Transcripción de audios",
  avisos_pedido: "Avisos de pedido",
  persona: "Atención de una persona",
  api: "Mensajes desde tu API",
  externo: "Mensajes de otros sistemas",
};

/** Una habilidad que esta versión no conoce no muestra su clave cruda. */
export const etiquetaHabilidad = (h: string): string => (ETIQUETA_HABILIDAD as Record<string, string>)[h] ?? "Otra";

export const AVISO_TEXTO: Record<TipoAviso, (umbral: 80 | 100) => string> = {
  RESPUESTAS_INCLUIDAS: (u) => (u === 100 ? "Ya usaste todas las respuestas incluidas en tu plan." : "Ya usaste el 80 % de las respuestas incluidas en tu plan."),
  RESPUESTAS_EXTRA: (u) => (u === 100 ? "Llegaste al tope de respuestas extra de este mes." : "Ya usaste el 80 % de tu tope de respuestas extra."),
  CLAVE_PROPIA: (u) => (u === 100 ? "Llegaste al tope de gasto con tu clave propia de IA." : "Ya usaste el 80 % de tu tope de gasto con tu clave propia de IA."),
};

// ---- meses (calendario de Asunción) ----------------------------------------------------------------------------------

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const NOMBRES_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** `AAAA-MM` del mes en curso en Asunción (la API cuenta el mes igual). */
export function mesActual(ahora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion", year: "numeric", month: "2-digit" }).formatToParts(ahora);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}`;
}

/** Los últimos 12 meses desde `desde` (incluido), del más nuevo al más viejo. */
export function mesesElegibles(desde: string): string[] {
  let [a, m] = desde.split("-").map(Number);
  const r: string[] = [];
  for (let i = 0; i < 12; i++) {
    r.push(`${a}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      a -= 1;
    }
  }
  return r;
}

export function nombreDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${NOMBRES_MES[m - 1] ?? mes} de ${a}`;
}

// ---- la consulta de la lista de conversaciones -----------------------------------------------------------------------

export const ORDENES = [
  { valor: "fecha", etiqueta: "Más recientes" },
  { valor: "respuestas", etiqueta: "Más respuestas" },
  { valor: "mensajes", etiqueta: "Más mensajes" },
  { valor: "contacto", etiqueta: "Nombre del contacto" },
] as const;
export type OrdenConversaciones = (typeof ORDENES)[number]["valor"];
export const TAMANIOS = [20, 50, 100] as const;

export type ConsultaCostos = {
  mes: string;
  q: string;
  pagina: number;
  tamanio: number;
  orden: OrdenConversaciones;
  dir: "asc" | "desc";
  habilidad: Habilidad | "";
};

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Lo que la URL puede traer, saneado: lo inválido se descarta (nunca llega a la API ni rompe la pantalla). */
export function leerConsultaCostos(params: Record<string, string | string[] | undefined>, mesPorDefecto: string): ConsultaCostos {
  const mes = uno(params.mes);
  const pagina = /^\d{1,5}$/.test(uno(params.pagina)) ? Number(uno(params.pagina)) : 0;
  const tamanio = Number.parseInt(uno(params.tamanio), 10);
  const orden = ORDENES.find((o) => o.valor === uno(params.orden))?.valor ?? "fecha";
  const habilidad = HABILIDADES.find((h) => h === uno(params.habilidad)) ?? "";
  return {
    mes: MES.test(mes) ? mes : mesPorDefecto,
    q: uno(params.q).trim().slice(0, 100),
    pagina: pagina >= 1 ? pagina : 1,
    tamanio: (TAMANIOS as readonly number[]).includes(tamanio) ? tamanio : TAMANIOS[0],
    orden,
    dir: uno(params.dir) === "asc" ? "asc" : "desc",
    habilidad,
  };
}

/** La URL de `/costos` con esta consulta; lo que está en su valor por defecto no se escribe. */
export function urlDeCostos(c: ConsultaCostos, mesPorDefecto: string): string {
  const q = new URLSearchParams();
  if (c.mes !== mesPorDefecto) q.set("mes", c.mes);
  if (c.q) q.set("q", c.q);
  if (c.habilidad) q.set("habilidad", c.habilidad);
  if (c.orden !== "fecha" || c.dir !== "desc") {
    q.set("orden", c.orden);
    q.set("dir", c.dir);
  }
  if (c.pagina > 1) q.set("pagina", String(c.pagina));
  if (c.tamanio !== TAMANIOS[0]) q.set("tamanio", String(c.tamanio));
  const s = q.toString();
  const hayLista = c.q || c.habilidad || c.pagina > 1 || c.orden !== "fecha" || c.dir !== "desc" || c.tamanio !== TAMANIOS[0];
  return `/costos${s ? `?${s}` : ""}${hayLista ? "#conversaciones" : ""}`;
}
