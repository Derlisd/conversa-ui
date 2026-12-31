/**
 * El contrato de `/bandeja` tal como sale por JSON. Copiado de la API (`src/bandeja`, rama de la Parte 1); las fechas son texto ISO.
 * Solo tipos: lo importan componentes de cliente.
 */

export type Pestania = "mias" | "sin_asignar" | "equipo" | "todas" | "bot" | "pospuestas" | "cerradas";
export type OrdenLista = "prioridad" | "antiguas" | "recientes";

export type EstadoConversacion = "ABIERTA" | "BOT" | "HUMANO" | "CERRADA";
export type TipoCanal = "WHATSAPP" | "SMS" | "EMAIL" | "WEBHOOK" | "INSTAGRAM" | "MESSENGER";
export type DireccionMensaje = "ENTRANTE" | "SALIENTE";
export type TipoMensaje = "TEXTO" | "ADJUNTO" | "OTRO" | "UBICACION";
export type EstadoMensaje = "ENCOLADO" | "ENVIADO" | "ENTREGADO" | "LEIDO" | "FALLIDO";
export type RolUsuario = "ADMIN" | "AGENTE";
export type EstadoPresencia = "DISPONIBLE" | "AUSENTE";
export type MotivoDerivacion =
  | "PEDIDO_CLIENTE"
  | "NO_PUEDE_RESOLVER"
  | "FRUSTRACION"
  | "FUERA_DE_ALCANCE"
  | "TOPE_MENSAJES"
  | "TOPE_INFERENCIA"
  | "FALLA_MODELO"
  | "FALLA_ENVIO"
  | "TOMADA_POR_AGENTE"
  | "DATO_NO_VERIFICADO"
  | "CUPO_AGOTADO"
  | "CLAVE_IA_RECHAZADA"
  | "FUERA_DEL_PLAN"
  | "COMPROBANTE_PAGO";
export type TipoEventoHilo = "DERIVADA" | "ASIGNADA" | "TOMADA" | "DEVUELTA_AL_BOT" | "POSPUESTA" | "REAPARECIO" | "RESUELTA" | "REABIERTA" | "ETIQUETADA" | "ETAPA_CAMBIADA";

export interface FiltrosBandeja {
  estado?: EstadoConversacion[];
  /** `yo`, `nadie` o el uuid de una persona. */
  asignado?: string;
  equipo_id?: string;
  canal_id?: string;
  etiqueta_ids?: string[];
  sin_responder?: boolean;
  ventana?: "abierta" | "por_vencer" | "cerrada";
  con_carrito?: boolean;
  con_descuento_pendiente?: boolean;
  sla?: "vencido" | "por_vencer";
  /** ISO 8601, sobre `ultimo_mensaje_en`. */
  desde?: string;
  hasta?: string;
  q?: string;
}

export type MotivoPrioridad = "SLA_VENCIDO" | "VENTANA_POR_VENCER" | "ESPERANDO" | "MONTO" | "INTENCION";

export interface Prioridad {
  puntaje: number;
  motivo: MotivoPrioridad | null;
  texto: string | null;
}

export interface Ventana {
  /** `aplica: false`: el canal no tiene ventana de 24 h y siempre se puede escribir. */
  aplica: boolean;
  abierta: boolean;
  vence_en: string | null;
  /** Hasta cuándo puede escribir cualquiera (es `vence_en`). Una API anterior no manda ni esta ni la que sigue. */
  libre_hasta?: string | null;
  /** Hasta cuándo puede escribir una persona: en Instagram y Messenger puede ser más que `libre_hasta`. */
  humana_hasta?: string | null;
}

export interface CanalBandeja {
  id: string;
  nombre: string;
  tipo: TipoCanal;
}

export interface CapacidadesCanal {
  plantillas: boolean;
  adjuntos: boolean;
  /** Los tipos de imagen que el canal muestra como foto. */
  imagenes_salientes: string[];
  ventana_24h: boolean;
  /** Los archivos que no son imagen; `null` (o sin el dato), todos. */
  documentos_salientes?: string[] | null;
  /** Falso: el texto que acompaña a un archivo sale como otro mensaje. */
  pie_en_adjunto?: boolean;
  /** Días que una persona puede escribir después del último mensaje del cliente; 0, solo las 24 h. */
  ventana_humana_dias?: number;
  /** El texto más largo que sale en un solo mensaje, en bytes; `null`, sin tope propio. */
  texto_max_bytes?: number | null;
}

/** `texto`: hasta 120 caracteres; en un audio, el comienzo de la transcripción. */
export type MensajeDeFila = { direccion: DireccionMensaje; tipo: TipoMensaje; texto: string | null; es_audio: boolean; fecha: string; /** La persona lo borró en la red: no hay texto. */ borrado?: boolean };

export interface FilaBandeja {
  id: string;
  estado: EstadoConversacion;
  canal_id: string;
  canal: CanalBandeja;
  /** `telefono` va enmascarado; null si el contacto no tiene. */
  /** `borrado`: sus datos se borraron. Una API anterior no lo manda. */
  contacto: { id: string; nombre: string | null; telefono: string | null; usuario_red?: string | null; borrado?: boolean };
  ultimo_mensaje: MensajeDeFila | null;
  /** Lo último que escribió el cliente, si ninguna persona lo contestó y lo que se ve arriba es otra cosa. Una API anterior no lo manda. */
  entrante_pendiente?: MensajeDeFila | null;
  ultimo_mensaje_en: string | null;
  /** El último mensaje del cliente, o null: va tal cual en `ultimo_entrante_visto`. */
  ultimo_entrante_id: string | null;
  /** De la persona que mira, con tope de 99. */
  no_leidos: number;
  menciones_sin_leer: number;
  asignado: { usuario_id: string; nombre: string } | null;
  equipo_id: string | null;
  etiquetas: { id: string; nombre: string; color: string }[];
  prioridad: Prioridad;
  ventana: Ventana;
  pospuesta_hasta: string | null;
  pospuesta_hasta_respuesta: boolean;
}

/** Lo que se puede hacer con un botón. Nada se hace solo: lo toca una persona. */
export type AccionSugerida =
  | { tipo: "RESPONDER" }
  | { tipo: "ETAPA"; etapa: Pick<Etapa, "id" | "nombre" | "color" | "tipo">; desde_etapa_id: string }
  | { tipo: "RECORDAR"; hasta: string };

export interface BriefPublico {
  estado: "PENDIENTE" | "LISTO" | "SIN_TECHO" | "FALLIDO" | "DESACTIVADO";
  /** Por qué se derivó, ya en palabras. */
  motivo: string;
  nota: string | null;
  /** Estos dos los escribe la IA: solo en `LISTO`. */
  resumen: string | null;
  proxima_accion: string | null;
  /** Null si no se puede hacer con un botón, si ya se hizo o si el cliente escribió después. Una API anterior no la manda. */
  accion?: AccionSugerida | null;
  generado_en: string | null;
  /** El cliente escribió después de lo que leyó el resumen. */
  desactualizado: boolean;
}

export interface PermisosDetalle {
  puede_tomar: boolean;
  puede_reasignar: boolean;
  puede_devolver: boolean;
  puede_responder: boolean;
  puede_resolver: boolean;
  /** Igual puede dar 409 `HAY_OTRA_ABIERTA`. */
  puede_reabrir: boolean;
  /** Notas y etiquetas; falso si solo la lee por una mención. */
  puede_escribir: boolean;
}

export interface DetalleConversacion extends Omit<FilaBandeja, "contacto" | "canal"> {
  canal: CanalBandeja & { capacidades: CapacidadesCanal };
  /** Sin enmascarar: es para quien ve la conversación. */
  contacto: { id: string; nombre: string | null; telefono_e164: string | null; usuario_red?: string | null; borrado?: boolean };
  derivada_motivo: MotivoDerivacion | null;
  derivada_en: string | null;
  resultado_cierre: { id: string; nombre: string } | null;
  /** El último mensaje del cliente si ninguna persona lo contestó; lo del bot no cuenta. Una API anterior no manda ni este ni el que sigue. */
  entrante_pendiente_id?: string | null;
  /** Cambia con cada respuesta de una persona. */
  ultima_respuesta_humana_en?: string | null;
  /** Hasta dónde leyó la persona que mira. */
  leido_hasta: string | null;
  permisos: PermisosDetalle;
  /** Lo que hay que saber de la derivación; null si no viene de una o la tiene el bot. */
  brief: BriefPublico | null;
}

export interface PaginaBandeja {
  items: FilaBandeja[];
  siguiente: string | null;
  /** La búsqueda llegó al tope de mensajes: pueden faltar conversaciones. */
  parcial: boolean;
}

export type ContadoresBandeja = Record<Exclude<Pestania, "cerradas">, number> & {
  no_leidas_mias: number;
  /** Los que dejaron de funcionar porque les rechazaron las credenciales. Una API anterior no lo manda. */
  canales_caidos?: (CanalBandeja & { de_meta: boolean })[];
  /** Los dos, también sin mirar ninguna conversación. Una API anterior no los manda: la pantalla queda como si se pudiera. */
  modo?: "CHATWOOT" | "CONECTA";
  permisos?: Pick<PermisosDetalle, "puede_tomar" | "puede_reasignar">;
};

export type AutorMensaje = { tipo: "cliente" | "persona" | "bot" | "automatizacion"; usuario_id?: string; nombre?: string; habilidad?: string | null };

export interface PersonaHilo {
  usuario_id: string;
  nombre: string;
}

export interface MensajeHilo {
  clase: "mensaje";
  id: string;
  conversacion_id: string;
  fecha: string;
  direccion: DireccionMensaje;
  tipo: TipoMensaje;
  texto: string | null;
  transcripcion: string | null;
  adjunto: { mime: string; url: string | null } | null;
  /** El archivo que se está tratando de traer, o que ya no se va a poder. Una API anterior no lo manda. */
  adjunto_faltante?: { estado: "PENDIENTE" | "PERDIDO"; mime: string | null } | null;
  ubicacion: { latitud: number; longitud: number } | null;
  estado: EstadoMensaje;
  error_legible: string | null;
  /** Falló, pero no se sabe si le llegó al cliente. Una API anterior no lo manda. */
  envio_incierto?: boolean;
  plantilla: boolean;
  autor: AutorMensaje;
  /** Lo escribió una persona en la app de la red, no acá. Una API anterior no manda ni este dato ni los dos que siguen. */
  origen_externo?: "INSTAGRAM" | "FACEBOOK" | null;
  /** Lo borraron en la red: sin texto ni archivo. */
  borrado_en?: string | null;
  editado_en?: string | null;
  /** Solo en la respuesta del bot que buscó o mostró productos. Una API anterior no lo manda. */
  criterio?: CriterioBot | null;
}

/** Con qué datos el bot recomendó en ese turno. */
export interface CriterioBot {
  busco: string | null;
  necesita: string | null;
  precio_min: number | null;
  precio_max: number | null;
  moneda: string | null;
  encontrados: number;
  mostrados: number;
  guia: string | null;
  priorizo: string | null;
}

export interface NotaHilo {
  clase: "nota";
  id: string;
  conversacion_id: string;
  fecha: string;
  texto: string;
  autor: { tipo: "persona" | "sistema"; usuario_id?: string; nombre?: string };
  menciones: PersonaHilo[];
}

export interface EventoHilo {
  clase: "evento";
  id: string;
  conversacion_id: string;
  fecha: string;
  tipo: TipoEventoHilo;
  usuario: PersonaHilo | null;
  detalle: unknown;
}

/** Encabeza, en orden de lectura, el ciclo `conversacion_id`: en la lista (de nuevo a viejo) va después de sus ítems. */
export interface CicloHilo {
  clase: "ciclo";
  conversacion_id: string;
  desde: string;
  texto: string;
}

export type ItemHilo = MensajeHilo | NotaHilo | EventoHilo | CicloHilo;

export interface MensajeEnviado {
  id: string;
  estado: EstadoMensaje;
  fecha: string;
  autor_usuario_id: string | null;
  /** Solo si ya falló. La API de hoy no lo manda acá: sin el dato se toma como incierto. */
  envio_incierto?: boolean;
}

export type TarjetaPanel = "cliente" | "carrito" | "descuento" | "pedidos" | "oportunidad" | "seguimientos" | "resumenes" | "ruteo" | "costo";
export type TarjetaLeida = { tipo: TarjetaPanel; datos: unknown } | { tipo: TarjetaPanel; error: "NO_DISPONIBLE" };

/** Lo que guarda una vista: los filtros y la pestaña donde se armó (las viejas no la traen). */
export type FiltrosVista = FiltrosBandeja & { pestania?: Pestania };

export interface Vista {
  id: string;
  nombre: string;
  filtros: FiltrosVista;
  orden_lista: OrdenLista;
  de_empresa: boolean;
  equipo_id: string | null;
}

export interface RespuestaRapida {
  id: string;
  atajo: string;
  titulo: string;
  texto: string;
  equipo_id: string | null;
}

export interface Etiqueta {
  id: string;
  nombre: string;
  color: string;
  usos: number;
}

export interface ResultadoCierre {
  id: string;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface Persona {
  usuario_id: string;
  nombre: string;
  rol: RolUsuario;
  estado: EstadoPresencia;
  conectado: boolean;
  /** Nombres de sus equipos activos. */
  equipos: string[];
}

export interface Equipo {
  id: string;
  nombre: string;
  utilizable: boolean;
}

export type Plantilla = {
  nombre: string;
  idioma: string;
  categoria: string;
  /** Con los `{{n}}` sin reemplazar. */
  cuerpo: string;
  /** Mayor n de `{{n}}` en el cuerpo. */
  variables: number;
  solo_cuerpo: boolean;
  costo_estimado: { monto: number; moneda: string } | null;
};

export interface Paginado<T> {
  items: T[];
  total: number;
  pagina: number;
  tamanio: number;
}

/* El tablero de ventas. */

export type TipoEtapa = "ABIERTA" | "GANADA" | "PERDIDA";
export type OrigenEtapa = "AUTO" | "PERSONA";
export type MotivoEtapa = "CONSULTO_PRODUCTO" | "ARMO_CARRITO" | "CONFIRMO_COMPRA" | "PAGO";

export interface Etapa {
  id: string;
  nombre: string;
  color: string;
  orden: number;
  tipo: TipoEtapa;
  /** Ata las reglas automáticas aunque la etapa se renombre. */
  clave: "NUEVA" | "INTERESADO" | "ARMANDO_PEDIDO" | "ESPERANDO_PAGO" | "GANADA" | "PERDIDA" | null;
}

export interface EtapaDeConversacion {
  id: string;
  en: string | null;
  origen: OrigenEtapa | null;
  /** Automático: un `MotivoEtapa`; de una persona, lo que escribió. */
  motivo: string | null;
}

export interface MontoBandeja {
  moneda: string;
  monto: string | number;
}

export type Tarjeta = FilaBandeja & { etapa: EtapaDeConversacion | null; monto: MontoBandeja | null; proxima_accion: string | null; accion?: AccionSugerida | null };

export interface ColumnaTablero {
  etapa: Etapa;
  total: number;
  montos: MontoBandeja[];
  items: Tarjeta[];
  siguiente: string | null;
}

export interface Tablero {
  columnas: ColumnaTablero[];
}

export interface CambioDeEtapa {
  etapa: EtapaDeConversacion;
  anterior_id: string | null;
}
