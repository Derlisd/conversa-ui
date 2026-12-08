import { texto } from "./formulario";

/** Configuración de la integración con el CRM de Novasis (`GET/PUT /panel/integracion-crm` y su espejo del operador). */
export type ValidadorModo = "APAGADO" | "OBSERVAR" | "APLICAR";
export type CopilotoEstado = "instalado" | "pendiente" | "no_configurado" | "apagado";

export type UsoIaDelMes = {
  total_usd: number;
  por_tipo: Record<string, number>;
  techo_usd: number | null;
  desde: string;
};

export type IntegracionCrm = {
  resumenes: boolean;
  inactividad_horas: number;
  captura_leads: boolean;
  copiloto: boolean;
  transcripcion: boolean;
  validador: ValidadorModo;
  retencion_resumen_meses: number;
  retencion_transcripcion_meses: number;
  aviso_privacidad: string;
  /** `null` = Novasis no vinculado, sin CRM o sin respuesta ahora. */
  capacidades: Record<string, unknown> | null;
  /** Por qué las capacidades no sirven (la API lo agrega; los campos ausentes se tratan con cautela). */
  capacidades_motivo?: MotivoCapacidades | null;
  /** Piezas de configuración que faltan en el servidor y mantienen apagada la integración (p. ej. `PUBLIC_BASE_URL`). */
  faltantes?: string[];
  copiloto_estado: CopilotoEstado;
  uso_ia: UsoIaDelMes;
  erp: { vinculado: boolean; invalida: boolean };
};

export type MotivoCapacidades = "SIN_SCOPE" | "SIN_CONECTA" | "SIN_CRM" | "SIN_RESPUESTA";

export const TEXTO_SIN_RESPUESTA = "Novasis no responde";

/**
 * El aviso de la clave del ERP, o `null` si no hay nada que avisar. Sólo avisa con ERP vinculado y clave vigente; el texto sale del
 * motivo que da la API. «Sin permiso de CRM» únicamente cuando el motivo es `SIN_SCOPE`: antes salía también cuando Novasis no contestaba.
 */
export function avisoCapacidades(d: Pick<IntegracionCrm, "erp" | "capacidades" | "capacidades_motivo">): string | null {
  if (!d.erp.vinculado || d.erp.invalida) return null;
  switch (d.capacidades_motivo) {
    case "SIN_SCOPE":
      return "La clave del ERP no tiene permiso de CRM";
    case "SIN_CONECTA":
      return "Novasis no tiene activado Conecta para esta empresa";
    case "SIN_CRM":
      return "Novasis no tiene activado el CRM para esta empresa";
    case "SIN_RESPUESTA":
      return TEXTO_SIN_RESPUESTA;
    default:
      // Sin motivo (API vieja): `null` quiere decir que Novasis no contestó, no que falte el permiso.
      return d.capacidades_motivo === undefined && d.capacidades === null ? TEXTO_SIN_RESPUESTA : null;
  }
}

/** «Apagado: falta configurar X» por cada pieza que falta; tolera que el campo no venga o traiga basura. */
export function avisosFaltantes(faltantes: unknown): string[] {
  if (!Array.isArray(faltantes)) return [];
  return faltantes.filter((f): f is string => typeof f === "string" && f.trim() !== "").map((f) => `Apagado: falta configurar ${f.trim()}`);
}

export const TEXTO_ACTIVAR_EMPRESA = "Activá la integración para esta empresa";

export type EstadoIntegracionCrm = { error?: string; guardado?: boolean };

/** Los mismos límites que la API (`LIMITES_INTEGRACION_CRM`): ella los vuelve a validar. */
export const LIMITES = {
  inactividad_horas: [2, 72],
  retencion_resumen_meses: [6, 60],
  retencion_transcripcion_meses: [1, 60],
  aviso_privacidad_max: 500,
} as const;

export const VALIDADORES: { valor: ValidadorModo; etiqueta: string; ayuda: string }[] = [
  { valor: "APAGADO", etiqueta: "Apagado", ayuda: "El bot no revisa los números de sus respuestas." },
  { valor: "OBSERVAR", etiqueta: "Observar", ayuda: "Marca los números que no puede verificar, sin cambiar lo que responde el bot." },
  { valor: "APLICAR", etiqueta: "Aplicar", ayuda: "Corrige o deriva a una persona cuando un número no se puede verificar." },
];

export const ETIQUETA_COPILOTO: Record<CopilotoEstado, string> = {
  instalado: "Instalado",
  pendiente: "Pendiente de instalar",
  no_configurado: "No configurado",
  apagado: "Apagado",
};

export const ETIQUETA_USO_IA: Record<string, string> = {
  BOT: "Bot",
  RESUMEN: "Resúmenes",
  COPILOTO_CONTEXTO: "Copiloto (contexto)",
  COPILOTO_SUGERENCIA: "Copiloto (sugerencias)",
  TRANSCRIPCION: "Transcripción",
  VALIDADOR_REINTENTO: "Validador (reintentos)",
};

/** Un entero dentro de `[min, max]` escrito con sólo dígitos; si no, `null`. */
export function leerEntero(valor: string, [min, max]: readonly [number, number]): number | null {
  const t = valor.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

/** Los textos de error, una sola fuente para el formulario (antes de enviar) y la acción. */
export const MENSAJES = {
  inactividad_horas: "Las horas de inactividad deben ser un número entero entre 2 y 72.",
  retencion_resumen_meses: "La retención de resúmenes debe ser un número entero de meses entre 6 y 60.",
  retencion_transcripcion_meses: "La retención de transcripciones debe ser un número entero de meses entre 1 y 60.",
  aviso_privacidad: `El aviso de privacidad puede tener hasta ${LIMITES.aviso_privacidad_max} caracteres.`,
  validador: "Elegí una opción válida para el validador de números.",
} as const;

/** Valida los campos numéricos de un formulario ya leído; devuelve el primer error o `null`. */
export function validarRangos(v: { inactividad_horas: string; retencion_resumen_meses: string; retencion_transcripcion_meses: string; aviso_privacidad: string }): string | null {
  if (leerEntero(v.inactividad_horas, LIMITES.inactividad_horas) === null) return MENSAJES.inactividad_horas;
  if (leerEntero(v.retencion_resumen_meses, LIMITES.retencion_resumen_meses) === null) return MENSAJES.retencion_resumen_meses;
  if (leerEntero(v.retencion_transcripcion_meses, LIMITES.retencion_transcripcion_meses) === null) return MENSAJES.retencion_transcripcion_meses;
  if (v.aviso_privacidad.length > LIMITES.aviso_privacidad_max) return MENSAJES.aviso_privacidad;
  return null;
}

/** Lee el formulario y arma el cuerpo del PUT (lo comparten la acción del panel y la de la consola). Las casillas viajan sólo si están marcadas: ausente = apagado. */
export function armarCuerpoIntegracionCrm(formData: FormData): { error: string } | { cuerpo: Record<string, unknown> } {
  const campos = {
    inactividad_horas: texto(formData, "inactividad_horas"),
    retencion_resumen_meses: texto(formData, "retencion_resumen_meses"),
    retencion_transcripcion_meses: texto(formData, "retencion_transcripcion_meses"),
    aviso_privacidad: texto(formData, "aviso_privacidad"),
  };
  const error = validarRangos(campos);
  if (error) return { error };
  const validador = texto(formData, "validador");
  if (!VALIDADORES.some((o) => o.valor === validador)) return { error: MENSAJES.validador };
  return {
    cuerpo: {
      resumenes: formData.get("resumenes") !== null,
      captura_leads: formData.get("captura_leads") !== null,
      copiloto: formData.get("copiloto") !== null,
      transcripcion: formData.get("transcripcion") !== null,
      validador,
      inactividad_horas: Number(campos.inactividad_horas),
      retencion_resumen_meses: Number(campos.retencion_resumen_meses),
      retencion_transcripcion_meses: Number(campos.retencion_transcripcion_meses),
      aviso_privacidad: campos.aviso_privacidad,
    },
  };
}

/** El 400 de la API trae el texto en castellano; si no, uno genérico. */
export const MENSAJE_GENERICO = "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.";

/** Dólares con dos decimales y coma (`1,50`), igual en servidor y navegador. */
export function usd(n: number): string {
  const [entero, dec] = n.toFixed(2).split(".");
  return `${entero},${dec}`;
}

/** `GET /operador/empresas/:id/integracion-crm/metricas` (por defecto, el mes en curso). */
export type MetricasDia = {
  dia: string;
  resumenes: { listo: number; descartado: number; sin_techo: number; fallidos: number };
  resumenes_costo_usd: number;
  leads: { lead_nuevo: number; lead_existente: number; cliente: number; ambiguo: number };
  copiloto: { contextos: number; sugerencias: number; copiadas: number; insertadas: number; enviadas: number };
  transcripciones: { lista: number; fallida: number; demasiado_largo: number; p50_seg: number | null; p95_seg: number | null };
  validador: { turnos_con_numeros: number; corregidos: number; fallback: number; observados: number; derivaciones_dato_no_verificado: number };
  ia_usd_por_tipo: Record<string, number>;
};
export type MetricasCrm = { por_dia: MetricasDia[]; alertas: { resumenes_fallidos: boolean; transcripcion_lenta: boolean } };
export type MuestraValidador = { turnos: { turno_id: string; iniciado_en: string; validacion: unknown; texto: string | null }[] };
