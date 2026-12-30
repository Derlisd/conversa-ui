/**
 * Recordatorios (seguimiento de clientes que no cerraron): los tipos de lo que contesta `/v1/panel/seguimiento…` y
 * `/v1/panel/seguimientos…`, la consulta de la URL y los nombres que se ven. Sin `server-only`: lo usan pantallas y
 * componentes de cliente. Las lecturas están en `seguimiento-servidor.ts`.
 *
 * **Nunca lo que le cuesta a Novasis.** `costo_plantilla` es la tarifa de Meta que la empresa le paga a Meta directo.
 */
import type { ImporteApi } from "./costos";
import type { ConfigListado } from "./listado";
import type { HorarioDelBot } from "./panel";

export type ClaveMotivo = "CARRITO" | "LO_PIENSA" | "DESCUENTO_SIN_USAR";
export type CalidadCanal = "GREEN" | "YELLOW" | "RED";
export type EstadoSeguimiento = "ACTIVO" | "CERRADO";
export type ResultadoSeguimiento =
  | "COMPRO" | "RESPONDIO" | "BAJA" | "PERSONA" | "AGOTADO" | "VENCIDO" | "SIN_VIA" | "REEMPLAZADO" | "CANCELADO" | "APAGADO" | "PAUSADO_CALIDAD" | "FALLIDO";

export type MotivoConfig = {
  clave: string;
  nombre: string;
  activo: boolean;
  /** Falso: el motivo todavía no tiene implementación; no se puede activar. */
  disponible?: boolean;
  /** La habilidad que el motivo exige además de Recordatorios, si está apagada (se ve deshabilitado). Null o ausente: no exige otra o está prendida. */
  requiere?: { habilidad: string; nombre: string } | null;
  intentos_horas: number[];
  pausado: { desde: string; causa: string } | null;
};
export type CanalSeguimiento = { canal_id: string; nombre: string; calidad: CalidadCanal | null; plantillas: { clave: string; estado: string }[] };
export type ConfigSeguimiento = {
  motivos: MotivoConfig[];
  horario: HorarioDelBot | null;
  horario_efectivo?: HorarioDelBot;
  tope_por_contacto_7d: 1 | 2;
  canales: CanalSeguimiento[];
  costo_plantilla: ImporteApi | null;
};
export type FilaSeguimiento = {
  id: string;
  /** Lo trae la API cuando se puede registrar el consentimiento o la baja desde la fila. */
  contacto_id?: string;
  /** `telefono` null: el canal no lo da (Instagram, Messenger, correo). */
  contacto: { nombre: string | null; telefono: string | null };
  canal_tipo?: string;
  conversacion_id: string;
  motivo: string;
  estado: EstadoSeguimiento;
  resultado: ResultadoSeguimiento | null;
  intentos_hechos: number;
  /** Los que salieron de verdad (`intentos_hechos` cuenta también los omitidos). */
  intentos_enviados: number;
  proximo_en: string | null;
  creado_en: string;
  compra_codigo: string | null;
};
export type ResumenSeguimiento = { programados: number; enviados: number; respondieron: number; compraron: number; bajas: number; sin_via: number };

// ---- consulta de la lista (la URL manda; los filtros y el orden los resuelve la API) ------------------------------------

export const MOTIVOS_FILTRO = ["CARRITO", "LO_PIENSA", "DESCUENTO_SIN_USAR"] as const;
export const RESULTADOS = ["COMPRO", "RESPONDIO", "BAJA", "PERSONA", "AGOTADO", "VENCIDO", "SIN_VIA", "REEMPLAZADO", "CANCELADO", "APAGADO", "PAUSADO_CALIDAD", "FALLIDO"] as const;

export const CONFIG_SEGUIMIENTOS: ConfigListado = {
  ordenes: ["creado_en", "proximo_en", "contacto", "motivo"],
  ordenDefecto: { orden: "creado_en", dir: "desc" },
  filtros: { estado: ["ACTIVO", "CERRADO"], motivo: MOTIVOS_FILTRO, resultado: RESULTADOS },
};

// ---- nombres que se ven ------------------------------------------------------------------------------------------------

const NOMBRE_MOTIVO: Record<string, string> = { CARRITO: "Carrito sin terminar", LO_PIENSA: "Lo está pensando", DESCUENTO_SIN_USAR: "Descuento sin usar" };
/** Un motivo que esta versión no conoce no muestra su clave cruda. */
export const nombreDeMotivo = (m: string): string => NOMBRE_MOTIVO[m] ?? "Otro";

const NOMBRE_RESULTADO: Record<ResultadoSeguimiento, string> = {
  COMPRO: "Compró",
  RESPONDIO: "Respondió",
  BAJA: "Pidió no recibir más",
  PERSONA: "Lo tomó una persona",
  AGOTADO: "Sin respuesta",
  VENCIDO: "Venció el carrito",
  SIN_VIA: "No se pudo enviar",
  REEMPLAZADO: "Lo reemplazó otro recordatorio",
  CANCELADO: "Cancelado",
  APAGADO: "Se apagó la habilidad",
  PAUSADO_CALIDAD: "Pausado por la calidad del número",
  FALLIDO: "Falló el envío",
};
export const nombreDeResultado = (r: string | null): string => (r === null ? "Terminado" : ((NOMBRE_RESULTADO as Record<string, string>)[r] ?? "Terminado"));
export const NOMBRE_RESULTADOS = NOMBRE_RESULTADO;

/** Tono de la etiqueta de un resultado: lo bueno en verde, lo que el cliente rechazó o falló en rojo, el resto neutro. */
export function tonoDeResultado(r: string | null): "ok" | "bad" | "warn" | "neutro" {
  if (r === "COMPRO" || r === "RESPONDIO") return "ok";
  if (r === "BAJA" || r === "FALLIDO") return "bad";
  if (r === "SIN_VIA" || r === "PAUSADO_CALIDAD") return "warn";
  return "neutro";
}

export const NOMBRE_CALIDAD: Record<CalidadCanal, string> = { GREEN: "Buena", YELLOW: "Regular", RED: "Mala" };
export const EXPLICA_CALIDAD: Record<CalidadCanal, string> = {
  GREEN: "Los recordatorios salen normal.",
  YELLOW: "Para cuidar el número, los recordatorios salen solo dentro de las 24 horas desde el último mensaje del cliente.",
  RED: "Para no perder el número, no sale ningún recordatorio por este canal hasta que Meta mejore la calidad.",
};
const NOMBRE_ESTADO_PLANTILLA: Record<string, string> = {
  PENDIENTE: "En revisión de Meta",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada por Meta",
  PAUSADA: "Pausada por Meta",
  DESACTIVADA: "Desactivada",
  ERROR_ALTA: "No se pudo crear",
};
export const nombreDeEstadoPlantilla = (e: string): string => NOMBRE_ESTADO_PLANTILLA[e] ?? "Sin dato";
export const tonoDeEstadoPlantilla = (e: string): "ok" | "warn" | "bad" | "neutro" => (e === "APROBADA" ? "ok" : e === "PENDIENTE" ? "warn" : e === "RECHAZADA" || e === "ERROR_ALTA" || e === "PAUSADA" ? "bad" : "neutro");
/** La clave de una plantilla se muestra como texto corrido (sin guiones bajos). */
export const nombreDePlantilla = (clave: string): string => clave.replace(/_/g, " ");

export const CAUSA_PAUSA: Record<string, string> = {
  BAJAS: "Muchos clientes pidieron no recibir más mensajes en la última semana. Lo pausamos para cuidar la calidad de tu número.",
};
export const causaDePausa = (causa: string): string => CAUSA_PAUSA[causa] ?? "Lo pausamos para cuidar la calidad de tu número.";

// ---- horas de los intentos -------------------------------------------------------------------------------------------

export const HORAS_MIN = 1;
export const HORAS_MAX = 47;
export const MENSAJE_HORAS = "Escribí de 1 a 3 horas, de menor a mayor y entre 1 y 47, separadas por coma (por ejemplo: 3, 22). El carrito vence a las 48 horas.";

/** `3, 22` → `[3, 22]`. Devuelve `null` si no es una lista válida (1 a 3 enteros crecientes entre 1 y 47). */
export function leerHoras(texto: string): number[] | null {
  const partes = texto.split(/[,;\s]+/).filter((p) => p !== "");
  if (partes.length < 1 || partes.length > 3) return null;
  const horas: number[] = [];
  for (const p of partes) {
    if (!/^\d{1,2}$/.test(p)) return null;
    const n = Number(p);
    if (n < HORAS_MIN || n > HORAS_MAX) return null;
    if (horas.length > 0 && n <= horas[horas.length - 1]) return null;
    horas.push(n);
  }
  return horas;
}
export const textoDeHoras = (horas: readonly number[]): string => horas.join(", ");

// ---- el mes del resumen -----------------------------------------------------------------------------------------------

export const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Por qué hoy «Carrito sin cerrar» no puede salir: el bot no arma carritos. `null` si los arma o no se sabe. */
export function avisoDeCarrito(bot: { herramientas: string[]; herramientas_disponibles: { nombre: string; disponible: boolean }[] } | null): string | null {
  const h = bot?.herramientas_disponibles.find((x) => x.nombre === "agregar_al_carrito");
  if (!bot || !h) return null;
  if (!h.disponible) return "Hoy no sale ninguno: para armar carritos hace falta el ERP vinculado con la tienda a la venta.";
  return bot.herramientas.includes(h.nombre) ? null : "Hoy no sale ninguno: el bot no arma carritos. Prendé «Agregar al carrito» en Bot, en Herramientas.";
}
