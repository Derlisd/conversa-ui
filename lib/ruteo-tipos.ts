/**
 * Tipos y textos del panel de ruteo (API `/mi-empresa/ruteo/*` de conversa). Sin `server-only`: lo usan las pantallas (servidor)
 * y los formularios (cliente). Contrato: `src/ruteo` y `src/panel` de conversa.
 */

export type PoliticaAusencia = "ESPERAR" | "RESPALDO";
export type AccionSla = "AVISAR" | "AVISAR_Y_REASIGNAR" | "REASIGNAR";

export type ConfigRuteo = {
  activo: boolean;
  duenio_erp: boolean;
  por_equipo: boolean;
  por_nombre: boolean;
  nombrar_al_agente: boolean;
  memoria_dias: number;
  politica_ausencia: PoliticaAusencia;
  equipo_defecto_id: string | null;
  sla_minutos: number | null;
  sla_accion: AccionSla;
  tope_abiertas_por_persona: number | null;
  /** La API lo guarda pero todavía no hace nada: la pantalla no lo ofrece ni lo manda. */
  bandeja_por_vendedor: boolean;
  exigir_en_linea: boolean;
  transicion_hasta: string | null;
  habilitado_servidor: boolean;
};

export type RequisitoFaltante = "chatwoot_cuenta_lista" | "webhook_cuenta" | "equipo_o_vinculo" | "verificado_en";
export type EstadoRuteo = {
  activo: boolean;
  habilitado_servidor: boolean;
  /** Atiende en la bandeja de Conecta: Chatwoot no interviene. Una API anterior no lo manda. */
  bandeja_propia?: boolean;
  requisitos: { ok: boolean; faltan: RequisitoFaltante[] };
  webhook: { registrado: boolean; verificado: boolean };
};

/** Cada requisito que falta, dicho en castellano llano. */
export const TEXTO_REQUISITO: Record<RequisitoFaltante, string> = {
  chatwoot_cuenta_lista: "Falta preparar la bandeja de Chatwoot de tu empresa (se prepara con el soporte de Novasis Conecta).",
  webhook_cuenta: "Falta registrar el aviso de cambios de Chatwoot. Se registra solo al activar.",
  equipo_o_vinculo: "Falta al menos un equipo con miembros o un vendedor vinculado a una persona.",
  verificado_en: "Falta verificar el aviso de Chatwoot: mové una conversación en Chatwoot (por ejemplo, asignala a otra persona) y esperá unos segundos.",
};
export const textoRequisito = (r: string): string => (TEXTO_REQUISITO as Record<string, string>)[r] ?? "Falta un requisito de la configuración.";

export type Pagina<T> = { items: T[]; total: number; pagina: number; tamanio: number };

/** Si la persona puede entrar a la bandeja de Chatwoot. `no_disponible`: integración apagada o cuenta sin terminar (no se ofrece «Dar acceso»). */
export type AccesoBandeja = "con_acceso" | "sin_acceso" | "no_disponible";

export type EstadoVinculo = "vinculado" | "roto" | "sugerido" | "sin_vincular";
export type FilaVendedor = {
  vendedor_ref: string;
  nombre: string;
  email: string | null;
  activo: boolean;
  clientes_con_telefono: number | null;
  estado: EstadoVinculo;
  vinculo: {
    id: string;
    usuario_id: string;
    usuario_email: string;
    codigo: string;
    respaldo_usuario_id: string | null;
    respaldo_equipo_id: string | null;
    politica: PoliticaAusencia | null;
    roto: boolean;
    confirmado_en: string | null;
    chatwoot_acceso?: AccesoBandeja;
  } | null;
  sugerencia: { usuario_id: string; email: string; chatwoot_acceso?: AccesoBandeja } | null;
};
export type Vinculos = Pagina<FilaVendedor> & {
  aviso: string | null;
  advertencias: string[];
  resumen: { vendedores: number; vinculados: number; sin_persona: number; sugeridas: number; rotos: number };
};

export type Equipo = {
  id: string;
  clave: string;
  nombre: string;
  descripcion_bot: string | null;
  ignora_duenio: boolean;
  activo: boolean;
  chatwoot_team_id: number | null;
  sincronizado: boolean;
  miembros: { usuario_id: string; email: string; con_chatwoot: boolean }[];
};

export type PersonaOpcion = { usuario_id: string; email: string };

export type Ausencia = {
  id: string;
  usuario_id: string;
  usuario_email: string;
  desde: string;
  hasta: string;
  motivo: string | null;
  respaldo_usuario_id: string | null;
  respaldo_email: string | null;
  vigente: boolean;
};

export type AtencionPersona = {
  usuario_id: string;
  email: string;
  rol: "ADMIN" | "AGENTE";
  alias_publico: string | null;
  visible_para_clientes: boolean;
  horario: Record<string, { desde: string; hasta: string }[]>;
  con_chatwoot: boolean;
  chatwoot_acceso?: AccesoBandeja;
  ausente_hasta: string | null;
};

export type Tarjeta = {
  vinculoId: string;
  vendedorNombre: string;
  codigo: string;
  enlace: string | null;
  motivoSinEnlace: "sin_canal_whatsapp" | null;
  textoEnlace: string;
  respuestaAutomatica: string | null;
  finSugerido: string;
};
export type Transicion = Pagina<Tarjeta> & { transicion_hasta: string | null };
export type Metricas = {
  desde: string;
  hasta: string;
  dias: { dia: string; vinculoId: string; vendedorNombre: string; con_codigo: number; ya_clientes: number; nuevos: number; enlace_descartado: number }[];
  cartera: { vinculoId: string; vendedorNombre: string; clientes_con_telefono: number; migrados: number; porcentaje: number }[] | null;
};

export type Ahora = {
  sin_asignar: { total: number; mas_antigua_minutos: number | null } | null;
  esperando_primera_respuesta: { total: number; mas_antigua_minutos: number | null };
  sla_vencidos: number;
  abiertas_por_persona: { usuario_id: string; email: string; abiertas: number; esperando: number }[];
};
export type FilaPersonaTablero = {
  usuario_id: string;
  email: string;
  abiertas: number;
  recibidas: number;
  por_paso: Record<string, number>;
  respondidas: number;
  mediana_primera_respuesta_s: number | null;
  pct_dentro_sla: number | null;
  derivadas_a_respaldo: number;
  respuestas_ajenas_dadas: number;
  respuestas_ajenas_recibidas: number;
  reasignaciones_manuales: number;
};
export type ConversacionTablero = {
  id: string;
  chatwoot_conversation_id: number | null;
  chatwoot_url: string | null;
  contacto_nombre: string | null;
  contacto_usuario_red?: string | null;
  canal_tipo?: string;
  asignado_a: string | null;
  asignado_email: string | null;
  equipo_id: string | null;
  equipo_nombre: string | null;
  paso: string | null;
  area: string | null;
  asignado_en: string;
  primera_respuesta_en: string | null;
  espera_minutos: number | null;
  sla_vencido: boolean;
  manual: boolean;
};
export type AlertaSalud = { codigo: string; mensaje: string; datos?: unknown };
export type Salud = {
  vendedores_sin_persona: number | null;
  personas_sin_chatwoot: number;
  equipos_vacios: { id: string; clave: string; nombre: string }[];
  fallos_aplicar_24h: number;
  sin_asignar: number;
  cartera_huerfana: number;
  webhook: { registrado: boolean; ultimo_aviso_en: string | null };
  alertas: AlertaSalud[];
};

export const FILTROS_CONVERSACION = ["sin_asignar", "esperando", "sla_vencido", "abiertas", "respuesta_ajena", "manual", "respaldo"] as const;
export type FiltroConversacion = (typeof FILTROS_CONVERSACION)[number];
export const ETIQUETA_FILTRO: Record<FiltroConversacion, string> = {
  sin_asignar: "Sin asignar",
  esperando: "Esperando primera respuesta",
  sla_vencido: "Con el plazo vencido",
  abiertas: "Abiertas",
  respuesta_ajena: "Respondidas por otra persona",
  manual: "Reasignadas a mano",
  respaldo: "Derivadas al respaldo",
};
/** Los filtros «de ahora»: ignoran el rango de fechas. */
export const FILTROS_AHORA: readonly FiltroConversacion[] = ["sin_asignar", "esperando", "sla_vencido", "abiertas"];

export const ETIQUETA_PASO: Record<string, string> = {
  duenio_erp: "Dueño del cliente",
  memoria: "Ya lo atendía",
  enlace: "Entró por un enlace",
  equipo_intencion: "Equipo del área",
  equipo_defecto: "Equipo por defecto",
  pedido_nombre: "Pidió hablar con alguien",
  sin_asignar: "Sin asignar",
};

/** Los tres avisos al cliente (D3) con un ejemplo, para que se vea qué le llega antes de activar «decirle con quién habla». */
export function ejemplosDeTraspaso(): { titulo: string; texto: string }[] {
  return [
    { titulo: "Pasa con su vendedor", texto: "Te paso con Juan, en un momento te responde." },
    { titulo: "Su vendedor no está y lo atiende un respaldo", texto: "Juan no está ahora; te atiende María." },
    { titulo: "Pasa con el equipo de un área", texto: "Te paso con el equipo de ventas, en un momento te responden." },
  ];
}

/** «hace 3 h 20 min» a partir de minutos. */
export function formatoMinutos(min: number | null | undefined): string {
  if (min === null || min === undefined) return "—";
  if (min < 1) return "menos de 1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} d ${h % 24} h`;
}
export function formatoSegundos(s: number | null | undefined): string {
  return s === null || s === undefined ? "—" : formatoMinutos(s / 60);
}

/** Lo que ve el operador del ruteo de una empresa (`GET /operador/empresas/:id/ruteo`, solo lectura). */
export type AlertaRuteoOperador = { codigo: string; mensaje: string; datos: Record<string, number | string | null> };
export type RuteoDeEmpresa = {
  config: Omit<ConfigRuteo, "habilitado_servidor">;
  requisitos: { ok: boolean; faltan: RequisitoFaltante[] };
  webhook: { registrado: boolean; verificado: boolean };
  salud: {
    vendedores_sin_persona: number | null;
    personas_sin_chatwoot: number;
    equipos_vacios: { id: string; clave: string; nombre: string }[];
    fallos_aplicar_24h: number;
    sin_asignar: number;
    cartera_huerfana: number;
    webhook: { registrado: boolean; ultimo_aviso_en: string | null };
  };
  alertas: AlertaRuteoOperador[];
  contadores_hoy: {
    dia: string;
    decisiones_por_paso: Record<string, number>;
    fallos_aplicar: number;
    sla_avisos: number;
    sla_reasignaciones: number;
    respuestas_ajenas: number;
    duenio_tardio: number;
  };
};
