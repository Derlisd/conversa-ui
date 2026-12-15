/**
 * Costos del holding (B13): los tipos de lo que contesta `/v1/operador/costos…` y `/v1/operador/tarifas…`, la consulta de la URL y
 * los nombres que se ven. Sin `server-only`: lo usan las pantallas y los componentes de cliente. Las lecturas están en
 * `costos-operador-servidor.ts`.
 *
 * Reglas que valen en toda la pantalla: **sin dato no es cero** (un importe nulo se dice «Sin dato»), **las monedas nunca se
 * suman** (cada total viene por moneda) y lo estimado y la habilidad deducida se marcan.
 */
import type { ImporteApi } from "./costos";
import type { ConfigListado } from "./listado";

export type EstadoClave = "ACTIVA" | "RECHAZADA" | null;
export type Pagador = "PLAN" | "EXCEDENTE" | "CLAVE_PROPIA" | "META_DIRECTO" | "PROVEEDOR_DIRECTO";
export type FuncionIa = "BOT" | "RESUMEN" | "COPILOTO" | "TRANSCRIPCION" | "VISION";
export const FUNCIONES_IA: readonly FuncionIa[] = ["BOT", "RESUMEN", "COPILOTO", "TRANSCRIPCION", "VISION"];

export type FilaCostosEmpresa = {
  tenant_id: string;
  nombre: string;
  /** Costo de Novasis (plan + respuestas extra), una cifra por moneda. */
  costo: ImporteApi[];
  venta: ImporteApi[];
  /** `null` = sin dato (costo sin importe, monedas sin tipo de cambio o nada que medir). */
  margen: ImporteApi | null;
  clave_propia: boolean;
  clave_estado: EstadoClave;
  usadas: number;
  incluidas: number | null;
  extra_usadas: number;
  alerta: 80 | 100 | null;
  sin_dato: number;
  estimados: number;
};

export type DetalleCostosEmpresa = {
  mes: string;
  tenant_id: string;
  nombre: string;
  costo: ImporteApi[];
  venta: ImporteApi[];
  margen: ImporteApi | null;
  por_pagador: { pagador: Pagador; respuestas: number; costo: ImporteApi[]; venta: ImporteApi[] }[];
  por_categoria: { categoria: string; pagador: Pagador; eventos: number; cantidad: string; costo: ImporteApi[]; estimados: number; habilidad_deducida: boolean }[];
  por_modelo: { modelo: string | null; pagador: Pagador; llamadas: number; tokens_entrada: number; tokens_salida: number; costo: ImporteApi[] }[];
  estimados: number;
};

export type OrigenCondiciones = "ERP" | "MANUAL";
export type ControlCostos = "REGISTROS" | "LIBRO";
export type SiClaveFalla = "DERIVAR" | "EXTRA_NOVASIS";

export type CondicionesHolding = {
  guardadas: {
    origen: OrigenCondiciones;
    control: ControlCostos;
    cupo_respuestas: number | null;
    precio_extra: string | null;
    moneda_extra: string | null;
    permite_extra: boolean;
    tope_extra_holding: number | null;
    funciones: FuncionIa[];
    si_clave_falla: SiClaveFalla;
    al_agotar: "DERIVAR" | "EXTRA";
    tope_extra_empresa: number | null;
    tope_clave_propia_usd: string | null;
    techo_inferencia_usd: string | null;
    erp_contratado: boolean | null;
    erp_verificado_en: string | null;
  };
  efectivas: { control: ControlCostos; extra_habilitado: boolean; tope_extra: number | null; contratado: boolean | null; erp_desactualizado: boolean };
  erp: {
    estado: "OK" | "SIN_ERP" | "NO_DISPONIBLE";
    plan: { contratado: boolean; cupo_respuestas: number | null; precio_extra: string | null; moneda: string | null; permite_extra: boolean; tope_extra: number | null; funciones: FuncionIa[] | null } | null;
  } | null;
  libro_habilitado: boolean;
  clave_propia: { guardada: boolean; estado: EstadoClave; motivo: string | null };
};

export type TipoTarifa = "IA" | "META" | "CAMBIO";
export const TIPOS_TARIFA: readonly TipoTarifa[] = ["IA", "META", "CAMBIO"];
export type Tarifa = {
  id: string;
  tipo: TipoTarifa;
  clave: string;
  mercado: string | null;
  prefijos: string[];
  precio_entrada: string;
  precio_salida: string | null;
  unidad: string;
  gratis_por_mes: number | null;
  moneda: string;
  vigente_desde: string;
  creada_en: string;
  anulada_en: string | null;
  nota: string | null;
};

export type FaltanteTarifa = { tipo: "IA" | "META"; clave: string; moneda: string; prefijo: string | null; eventos: number; empresas: number; tiene_tarifa: boolean };

// ---- nombres que se ven ----------------------------------------------------------------------------------------------

export const ETIQUETA_PAGADOR: Record<Pagador, string> = {
  PLAN: "Plan de Novasis",
  EXCEDENTE: "Respuestas extra (Novasis)",
  CLAVE_PROPIA: "Clave propia de IA de la empresa",
  META_DIRECTO: "La empresa a Meta",
  PROVEEDOR_DIRECTO: "La empresa al proveedor del canal",
};

const ETIQUETA_CATEGORIA: Record<string, string> = {
  IA_BOT: "IA · respuestas del bot",
  IA_RESUMEN: "IA · resúmenes",
  IA_COPILOTO: "IA · copiloto",
  IA_TRANSCRIPCION: "IA · transcripción de audios",
  IA_VISION: "IA · lectura de imágenes",
  META_MARKETING: "Meta · marketing",
  META_UTILITY: "Meta · utilidad",
  META_AUTHENTICATION: "Meta · autenticación",
  META_SERVICE: "Meta · servicio",
  META_OTRA: "Meta · otra categoría",
  SMS: "SMS",
  RESPUESTA_EXTRA: "Respuesta extra",
  APERTURA: "Apertura del libro",
};
export const etiquetaCategoria = (c: string): string => ETIQUETA_CATEGORIA[c] ?? "Otra";
export const etiquetaPagador = (p: string): string => (ETIQUETA_PAGADOR as Record<string, string>)[p] ?? "Otro";

export const ETIQUETA_FUNCION: Record<FuncionIa, string> = {
  BOT: "Respuestas del bot",
  RESUMEN: "Resúmenes",
  COPILOTO: "Copiloto",
  TRANSCRIPCION: "Transcripción de audios",
  VISION: "Lectura de imágenes",
};

export const ETIQUETA_TIPO_TARIFA: Record<TipoTarifa, string> = { IA: "IA (por millón de unidades de texto)", META: "Meta (por mensaje entregado)", CAMBIO: "Tipo de cambio" };
export const CATEGORIAS_META = ["META_MARKETING", "META_UTILITY", "META_AUTHENTICATION", "META_SERVICE", "META_OTRA"] as const;

// ---- la lista de empresas --------------------------------------------------------------------------------------------

export const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const SI_NO = ["true", "false"] as const;

/** `GET /operador/costos`: mes, tres filtros sí/no, orden y página. Todo en la URL, todo resuelto por la API. */
export const CONFIG_COSTOS_EMPRESAS: ConfigListado = {
  ordenes: ["nombre", "costo", "usadas", "alerta"],
  ordenDefecto: { orden: "nombre", dir: "asc" },
  filtros: { clave_propia: SI_NO, en_alerta: SI_NO, con_sin_dato: SI_NO },
  filtrosLibres: { mes: MES },
};

export const FILTROS_COSTOS: { nombre: "clave_propia" | "en_alerta" | "con_sin_dato"; etiqueta: string; si: string; no: string }[] = [
  { nombre: "clave_propia", etiqueta: "Clave propia de IA", si: "Con clave propia", no: "Sin clave propia" },
  { nombre: "en_alerta", etiqueta: "Uso de cupos", si: "En alerta (80 % o más)", no: "Sin alerta" },
  { nombre: "con_sin_dato", etiqueta: "Datos faltantes", si: "Con datos faltantes", no: "Sin datos faltantes" },
];

/** `AAAA-MM` en Asunción: el mismo corte de mes que usa la API. */
export function mesDeAsuncion(ahora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion", year: "numeric", month: "2-digit" }).formatToParts(ahora);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}`;
}

/** Los últimos 12 meses desde `desde` (incluido), del más nuevo al más viejo. */
export function mesesParaElegir(desde: string): string[] {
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

export const esMesEnCurso = (mes: string, ahora: Date = new Date()): boolean => mes === mesDeAsuncion(ahora);

/** El aviso que acompaña a la exportación del mes en curso: es una foto parcial y no se carga junto con la del mes cerrado. */
export const AVISO_EXPORTACION_PARCIAL =
  "Esta exportación es una foto hasta ahora; la del mes cerrado vuelve a traer todo, no cargues las dos en contabilidad.";

/** La ruta de la exportación (la sirve la consola con la sesión del servidor; el navegador nunca ve el token). */
export function urlDeExportacion(mes: string): string {
  return `/costos-empresas/exportar?mes=${encodeURIComponent(mes)}`;
}

/** Nombre del archivo que se descarga. */
export const nombreDeArchivo = (mes: string): string => `costos-${mes}.csv`;

/** «Parcial hasta …»: lo dice la primera fila del CSV de un mes sin terminar. */
export const esCsvParcial = (csv: string): boolean => /^﻿?"?Parcial hasta/i.test(csv);

// ---- tarifas ---------------------------------------------------------------------------------------------------------

/** `GET /operador/tarifas`: tipo, moneda, incluir anuladas, orden y página. */
export const CONFIG_TARIFAS: ConfigListado = {
  ordenes: ["vigente_desde", "creada_en", "clave"],
  ordenDefecto: { orden: "vigente_desde", dir: "desc" },
  filtros: { tipo: TIPOS_TARIFA, incluir_anuladas: ["true"] },
  filtrosLibres: { moneda: /^[A-Z]{3}$/ },
};

/** `0.0350` → «0,0350»: el mismo decimal de la API con coma, sin pasar por `number`. */
export const decimalConComa = (v: string): string => v.replace(".", ",");

/** «USD 0,0350 por mensaje», «USD 0,15 / 0,60 por millón (entrada / salida)», «1 USD = PYG 7.500»… tal como se cargó. */
export function textoPrecioTarifa(t: Pick<Tarifa, "tipo" | "precio_entrada" | "precio_salida" | "moneda">): string {
  const e = decimalConComa(t.precio_entrada);
  if (t.tipo === "IA") return `${t.moneda} ${e}${t.precio_salida ? ` / ${decimalConComa(t.precio_salida)}` : ""} por millón (entrada${t.precio_salida ? " / salida" : ""})`;
  if (t.tipo === "META") return `${t.moneda} ${e} por mensaje entregado`;
  return `${t.moneda} ${e} por unidad`;
}

/** Qué mercado: el nombre y sus prefijos telefónicos (gana el más largo). */
export function textoMercado(t: Pick<Tarifa, "mercado" | "prefijos">): string {
  const pref = t.prefijos.length ? `+${t.prefijos.join(", +")}` : "";
  if (t.mercado && pref) return `${t.mercado} (${pref})`;
  return t.mercado ?? (pref || "Todos");
}

/** Qué falta, en palabras: «Modelo x», «Meta · marketing, mercado +595». */
export function textoFaltante(f: Pick<FaltanteTarifa, "tipo" | "clave" | "prefijo">): string {
  if (f.tipo === "IA") return `Modelo de IA ${f.clave}`;
  return `${etiquetaCategoria(f.clave)}${f.prefijo ? `, destino +${f.prefijo}` : ", destino sin identificar"}`;
}
