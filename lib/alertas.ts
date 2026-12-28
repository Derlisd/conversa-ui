/**
 * Las alertas de la pantalla "Hoy": función pura, sin fetch. Recibe las filas
 * del tablero (`GET /operador/tablero`) y devuelve lo que necesita que alguien
 * haga algo, lo más grave primero.
 *
 * Clases del Proyecto 2, todas accionables (R9: sin silenciar; el anti-objetivo de fatiga
 * se cubre con que cada una tenga un botón):
 *   - `techo`:    80% del techo mensual -> media; 100% -> alta (R10).
 *   - `entregas`: una o más entregas RENDIDAS **sin resolver** (de cualquier antigüedad) -> alta.
 *     La alerta dura lo que dura el problema: `RENDIDA` ya significa "nadie la reintentó" (reintentar la
 *     devuelve a PENDIENTE), así que no vence a las 24 h. Las "nuevas hoy" sólo se cuentan en el detalle.
 *   - `canal`:    un canal con mensajes FALLIDOS en las últimas 24 h -> media (sólo `tasa` escala a alta, y cuando
 *     dispara suprime a `canal`: ver el comentario en `calcularAlertas`).
 *
 * Clases del Proyecto 3 ("alertas que no mienten": avisan de lo que NO está pasando):
 *   - `canal-mudo`:     el proveedor nos AFIRMÓ que el canal está caído (DESCONECTADO, alta) o pide QR (media).
 *     NO_SONDEABLE / CONECTADO no alertan: "no se puede saber" en cada canal de Meta sería fatiga. DESCONOCIDO sólo si dura (`canal-sin-respuesta`).
 *   - `canal-falla`:    FALLA_INTERNA, "no pudimos ni preguntar" (falló nuestro lado o el canal no tiene
 *     credenciales usables). NO afirma que el canal esté caído ni que sea un bug nuestro.
 *   - `canal-sin-respuesta`: DESCONOCIDO (preguntamos y no contestó) por más de DESCONOCIDO_HORAS, medido desde que el estado
 *     CAMBIÓ (`chequeo.desde`; sin esa fecha no dispara). NO afirma que el canal esté caído. NO_SONDEABLE no alerta nunca.
 *   - `credencial-rechazada`: el proveedor AFIRMÓ que la credencial no sirve (alta, sin umbral). Suprime `entrante` y `canal`
 *     de ese canal. Acción: renovar la credencial.
 *   - `borrados`:       pedidos de borrado de datos de más de 7 días sin resolver -> alta. También en la empresa suspendida y en la
 *     propia: quien espera es una persona, no el servicio.
 *   - `sonda`:          hay mediciones rancias: UNA alerta para todo el sistema, de ninguna empresa.
 *   - `entrante`:       un canal dejó de recibir, o nunca recibió, o es de Meta y no confirmó el webhook.
 *   - `sin-despachar` / `trabados` / `entregas` (estancadas): error NUESTRO.  `sin-acuse`: el proveedor.
 *   - `libro-costos`:   cobros de Meta que el libro rechazó y quedaron aparcados (deuda 76): error NUESTRO, alta.
 *   - `tasa`:           tasa de mensajes fallados en las últimas 24 h, con piso de volumen (el techo sigue siendo del mes).
 *   - `incompleta`:     UNA por empresa, la de severidad más baja: es un estado, no un evento.
 * La empresa del propio operador (`es_operador_propio`) y las empresas SUSPENDIDAS no generan ninguna alerta de cliente.
 * `chequeo.rancio` lo calcula la API: acá no se recalcula.
 *
 * NO hay alerta de "token por vencer" (R2): §9.10 del diseño dice que el
 * vencimiento no se guarda ni se calcula, y construirla sería inventar una
 * fecha. El mockup la muestra; la consola no.
 *
 * **`techo_mensual` `null` o `0` significan ILIMITADO** (`src/tenants/techo.ts`
 * de la API, `esIlimitado`). Leer el 0 al revés ("cero permitidos") pintaría de
 * rojo a toda empresa sin techo: fatiga de alertas instantánea (§5). Por eso la
 * comparación se corta ANTES de dividir: no hay denominador que pueda dar
 * `Infinity` o `NaN`.
 */

import { DESCONOCIDO_HORAS, EMPRESA_INCOMPLETA_DIAS, HANDSHAKE_GRACIA_HORAS, SILENCIO_ENTRANTE_HORAS, TASA_ALTA_PCT, TASA_MEDIA_PCT, TASA_PISO_MENSAJES } from "./umbrales";

export type EstadoChequeo = "CONECTADO" | "QR_PENDIENTE" | "DESCONECTADO" | "DESCONOCIDO" | "NO_SONDEABLE" | "FALLA_INTERNA" | "CREDENCIAL_RECHAZADA";

export type CanalTablero = {
  id: string;
  tipo: string;
  proveedor: string;
  fallando: boolean;
  /** ISO 8601. */
  creado_en: string;
  /**
   * Lo último que la sonda midió. `rancio` lo calcula la API (una medición vieja no es una medición): la consola
   * NO lo recalcula, sólo lo respeta.
   */
  chequeo: {
    estado: EstadoChequeo | null;
    /** Cuándo se MIDIÓ. La sonda lo reescribe cada pocos minutos: no dice desde cuándo está así. */
    en: string | null;
    /** Cuándo el ESTADO cambió. Es el único dato válido para "desde cuándo"; `null`: no se sabe, y no se reemplaza por `en`. */
    desde: string | null;
    rancio: boolean;
  };
  /** Primer fallo que se ve, nunca más viejo que 24 h (la ventana de "fallando"): no es cuándo empezó el problema. */
  fallando_desde: string | null;
  /** Derivado por la API de su catálogo de capacidades. No se duplica acá. */
  recibe_entrantes: boolean;
  ultimo_entrante_en: string | null;
  webhook_verificado_en: string | null;
};

export type FilaTablero = {
  id: string;
  nombre: string;
  slug: string;
  ruc: string | null;
  estado: "ACTIVO" | "SUSPENDIDO";
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  /** `null` o `0`: ilimitado. El endpoint no calcula ningún porcentaje. */
  techo_mensual: number | null;
  canales: CanalTablero[];
  /** SALIENTES del período, **fallados incluidos** (es la cifra que se compara con el techo). */
  mensajes_enviados: number;
  /** Subconjunto de `mensajes_enviados`. No se resta. */
  mensajes_fallados: number;
  /** SALIENTES de las últimas 24 h (con los fallados): es lo que mide la alerta `tasa`. NO es el período del techo. */
  mensajes_enviados_24h: number;
  /** Subconjunto de `mensajes_enviados_24h`. */
  mensajes_fallados_24h: number;
  /** Las que se rindieron en las últimas 24 h ("nuevas hoy"), sin importar `desde`/`hasta`. NO decide la alerta. */
  entregas_rendidas: number;
  /** RENDIDAS de cualquier antigüedad: nadie las reintentó. Es la cifra que decide la alerta y no vence. */
  entregas_rendidas_sin_resolver: number;
  entregas_rendidas_sin_resolver_desde: string | null;
  personas: number;
  /** La empresa del propio operador: no es un cliente y no genera alertas de cliente. */
  es_operador_propio: boolean;
  mensajes_sin_despachar: number;
  mensajes_sin_despachar_desde: string | null;
  mensajes_sin_acuse: number;
  mensajes_sin_acuse_desde: string | null;
  mensajes_trabados_en_enviado: number;
  mensajes_trabados_en_enviado_desde: string | null;
  entregas_estancadas: number;
  entregas_estancadas_desde: string | null;
  /** Deuda 76: cobros de Meta que el libro de costos rechazó varias veces y quedaron aparcados (plata sin anotar). */
  costos_asientos_fallidos: number;
  /** El aviso aparcado más viejo (su última actualización); `null` si no hay. */
  costos_asientos_fallidos_desde: string | null;
  /** Pedidos de borrado de datos pendientes hace más de 7 días (la API ya filtra la antigüedad). Una API anterior no los manda. */
  borrados_sin_resolver?: number;
  borrados_sin_resolver_desde?: string | null;
};

export type ClaseAlerta =
  | "techo"
  | "entregas"
  | "canal"
  | "canal-mudo"
  | "canal-falla"
  | "canal-sin-respuesta"
  | "credencial-rechazada"
  | "entrante"
  | "sin-despachar"
  | "sin-acuse"
  | "trabados"
  | "libro-costos"
  | "tasa"
  | "incompleta"
  | "borrados"
  | "sonda";

export type Alerta = {
  clase: ClaseAlerta;
  severidad: "media" | "alta";
  titulo: string;
  detalle: string;
  accion: { texto: string; href: string };
  /** Agregado al contrato del brief: el encabezado cuenta empresas, no alertas. `null`: la sonda, que no es de ninguna. */
  empresaId: string | null;
  /**
   * ISO: desde cuándo (o, para la tasa, desde cuándo se mide). `null` cuando no se sabe: `techo` (contador
   * mensual, no un evento) o un dato que la API no trae. NUNCA se reemplaza por otra fecha (p. ej. la del chequeo
   * o "ahora"): un "desde" inventado es la mentira que estas alertas vinieron a evitar.
   */
  desde: string | null;
  /** Cómo se lee `desde` si no es "Desde el": el primer fallo visto no es el inicio del problema. */
  desdeRotulo?: string;
};

const HORA = 3_600_000;
const DIA = 24 * HORA;
const plural = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${entero(n)} ${varios}`);
const masViejo = (fechas: string[]): string => fechas.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
/** La más vieja de las fechas que se conocen; `null` si no se conoce ninguna. */
const masViejaConocida = (fechas: (string | null)[]): string | null => {
  const conocidas = fechas.filter((d): d is string => d !== null);
  return conocidas.length === 0 ? null : masViejo(conocidas);
};

/** Cómo se llama cada proveedor en pantalla. Una sola lista para el tablero y el panel: si no, el día que se renombra uno, dicen cosas distintas. */
const NOMBRE_PROVEEDOR: Record<string, string> = {
  META_CLOUD: "Meta",
  EVOLUTION_CLOUD: "Evolution Cloud",
  EVOLUTION_BAILEYS: "Evolution",
  TWILIO_SMS: "Twilio",
  SMTP: "SMTP",
  META_INSTAGRAM: "Meta",
  META_MESSENGER: "Meta",
};
/**
 * Cuáles canales, para que el operador sepa cuál mirar: "WhatsApp (Meta)", y "2 WhatsApp (Evolution)" si hay dos iguales
 * (no se colapsan en uno). El tablero no trae el identificador del canal: tipo y proveedor es lo máximo que el dato sabe.
 */
const nombresDeCanales = (cs: CanalTablero[]): string => {
  const cuenta = new Map<string, number>();
  for (const c of cs) {
    const etiqueta = nombreDeCanal(c.tipo, c.proveedor);
    cuenta.set(etiqueta, (cuenta.get(etiqueta) ?? 0) + 1);
  }
  return [...cuenta].map(([etiqueta, n]) => (n === 1 ? etiqueta : `${n} ${etiqueta}`)).join(", ");
};

/** Los que Meta avisa los mensajes solo si quedó suscripto (handshake o suscripción de la página). */
const PROVEEDORES_CON_SUSCRIPCION = new Set(["META_CLOUD", "META_INSTAGRAM", "META_MESSENGER"]);
/** De estos siempre se registró la suscripción: sin registro es que Meta la rechazó al reactivar, aunque antes hayan llegado mensajes. */
const PROVEEDORES_DE_PAGINA = new Set(["META_INSTAGRAM", "META_MESSENGER"]);

const UMBRAL_MEDIA = 80;
const UMBRAL_ALTA = 100;

const NOMBRE_TIPO: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", WEBHOOK: "Webhook", INSTAGRAM: "Instagram", MESSENGER: "Messenger" };
export const nombreDeTipo = (tipo: string): string => NOMBRE_TIPO[tipo] ?? tipo;
/** Un proveedor que no se conoce se dice tal cual, igual que `nombreDeTipo`. */
export const nombreDeProveedor = (proveedor: string): string => NOMBRE_PROVEEDOR[proveedor] ?? proveedor;

/** El canal como lo lee una persona: «WhatsApp (Meta)», «SMS (Twilio)», «Email (SMTP)». Un valor que no se conoce se dice tal cual. */
export const nombreDeCanal = (tipo: string, proveedor: string): string => `${nombreDeTipo(tipo)} (${nombreDeProveedor(proveedor)})`;

const entero = (n: number) => new Intl.NumberFormat("es-PY").format(n);

/**
 * Porcentaje ENTERO hacia abajo, o `null` si no hay techo. Hacia abajo a
 * propósito: el 79,9% no puede mostrarse como "80%" ni el 99,6% como "100%".
 */
export function porcentajeDeTecho(enviados: number, techo: number | null): number | null {
  // `null` o `0`: ilimitado (`esIlimitado` de la API). Se corta ANTES de dividir.
  if (techo === null || techo === 0) return null;
  return Math.floor((enviados * 100) / techo);
}

/**
 * LA ÚNICA fuente de los umbrales de techo (R10). Tanto la alerta como la
 * barra de la tabla preguntan acá, así que no pueden discrepar; un test lo
 * recorre de 0 a 150%.
 */
export function nivelDeTecho(pct: number): "alta" | "media" | null {
  if (pct >= UMBRAL_ALTA) return "alta";
  if (pct >= UMBRAL_MEDIA) return "media";
  return null;
}


/**
 * La severidad de la tasa de fallos del mes, o `null` si no hay piso de mensajes o no llega al umbral. Es la ÚNICA
 * definición: la alerta `tasa` y la supresión de `canal` preguntan acá. Comparación exacta (sin redondear): 24,9 % no es 25 %.
 */
function nivelDeTasa(f: FilaTablero): "alta" | "media" | null {
  // Las cifras de 24 h, NO las del mes: el mes es del techo. Con el mes, 900 fallos de hoy sobre 100 mil del mes eran 0,9 %.
  if (f.mensajes_enviados_24h < TASA_PISO_MENSAJES) return null;
  if (f.mensajes_fallados_24h * 100 >= f.mensajes_enviados_24h * TASA_ALTA_PCT) return "alta";
  if (f.mensajes_fallados_24h * 100 >= f.mensajes_enviados_24h * TASA_MEDIA_PCT) return "media";
  return null;
}

/** El proveedor nos AFIRMÓ que la credencial no sirve, con una medición vigente (una rancia no afirma nada). */
const credencialRechazada = (c: CanalTablero) => !c.chequeo.rancio && c.chequeo.estado === "CREDENCIAL_RECHAZADA";

/** Las alertas de lo que NO está pasando y de lo que se atascó (Proyecto 3), de UNA empresa de cliente. */
function alertasDeSilencio(f: FilaTablero, ahora: Date): Alerta[] {
  const alertas: Alerta[] = [];
  const t = ahora.getTime();
  const base = { empresaId: f.id };
  const edad = (iso: string) => t - Date.parse(iso);

  // Canal mudo / canal-falla: sólo mediciones vigentes (`rancio` ya lo decidió la API).
  const vigentes = f.canales.filter((c) => !c.chequeo.rancio);
  const fechaChequeo = (c: CanalTablero) => c.chequeo.desde;
  const desconectados = vigentes.filter((c) => c.chequeo.estado === "DESCONECTADO");
  const sinQr = vigentes.filter((c) => c.chequeo.estado === "QR_PENDIENTE");
  if (desconectados.length + sinQr.length > 0) {
    const mudos = [...desconectados, ...sinQr];
    const alta = desconectados.length > 0;
    const nd = desconectados.length;
    const nq = sinQr.length;
    // El texto dice TODO lo que hay: con un desconectado y dos esperando QR no puede hablar sólo del desconectado (los
    // otros dos quedarían invisibles). Son dos cosas que hacer: reconectar y escanear.
    const titulo =
      nd > 0 && nq > 0
        ? `${plural(nd + nq, "canal", "canales")} de ${f.nombre} necesitan que los reconectes: ${nd} ${nd === 1 ? "desconectado" : "desconectados"} y ${nq} ${nq === 1 ? "espera" : "esperan"} el QR`
        : nd > 0
          ? `${plural(nd, "canal", "canales")} de ${f.nombre} ${nd === 1 ? "está desconectado" : "están desconectados"}`
          : `${plural(nq, "canal", "canales")} de ${f.nombre} ${nq === 1 ? "espera" : "esperan"} que se escanee el QR`;
    const detalleDesconectados = `El proveedor informa que ${nombresDeCanales(desconectados)} ${nd === 1 ? "no está conectado" : "no están conectados"}: no entra ni sale nada por ahí.`;
    const detalleQr = `${nd > 0 ? "Además, " : ""}${nombresDeCanales(sinQr)} ${nq === 1 ? "no está vinculado" : "no están vinculados"} todavía.`;
    alertas.push({
      ...base,
      clase: "canal-mudo",
      severidad: alta ? "alta" : "media",
      titulo,
      detalle: [nd > 0 ? detalleDesconectados : "", nq > 0 ? detalleQr : ""].filter(Boolean).join(" "),
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: masViejaConocida((alta ? desconectados : mudos).map(fechaChequeo)),
    });
  }

  // Credencial rechazada: un HECHO desde el primer sondeo (el proveedor lo afirmó), así que no espera ningún umbral. Es el
  // token vencido del §2.1: no falla ningún mensaje, y sin esto no hay señal. Se lee distinto de un error nuestro y de un
  // canal desconectado (el número puede estar perfecto: lo que no sirve es la credencial).
  const rechazadas = f.canales.filter(credencialRechazada);
  if (rechazadas.length > 0) {
    alertas.push({
      ...base,
      clase: "credencial-rechazada",
      severidad: "alta",
      titulo: `El proveedor rechazó las credenciales de ${rechazadas.length === 1 ? "un canal" : `${rechazadas.length} canales`} de ${f.nombre}`,
      detalle: `${nombresDeCanales(rechazadas)}: el proveedor dice que la credencial no sirve. Renovar la credencial del canal.`,
      accion: { texto: "Renovar credenciales", href: `/empresas/${f.id}/canales` },
      desde: masViejaConocida(rechazadas.map(fechaChequeo)),
    });
  }

  const falla = vigentes.filter((c) => c.chequeo.estado === "FALLA_INTERNA");
  if (falla.length > 0) {
    // Dos causas posibles, y no podemos distinguirlas desde acá: falló nuestro lado o el canal no tiene
    // credenciales usables. Por eso NO dice "caído" ni "bug nuestro": mandaría a llamar o a leer logs sin motivo.
    alertas.push({
      ...base,
      clase: "canal-falla",
      severidad: "media",
      titulo: `No se pudo consultar ${falla.length === 1 ? "un canal" : `${falla.length} canales`} de ${f.nombre}`,
      detalle: `${nombresDeCanales(falla)}: no se pudo consultar el canal. Revisar su configuración y nuestros logs.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: masViejaConocida(falla.map(fechaChequeo)),
    });
  }

  // Un canal sondeable que lleva más de una hora sin poder consultarse. Sin `chequeo.desde` no sabemos desde cuándo: no dispara.
  const sinRespuesta = vigentes.filter(
    (c) => c.chequeo.estado === "DESCONOCIDO" && c.chequeo.desde !== null && edad(c.chequeo.desde) >= DESCONOCIDO_HORAS * HORA,
  );
  if (sinRespuesta.length > 0) {
    alertas.push({
      ...base,
      clase: "canal-sin-respuesta",
      severidad: "media",
      titulo: `No pudimos consultar ${sinRespuesta.length === 1 ? "un canal" : `${sinRespuesta.length} canales`} de ${f.nombre}`,
      // No dice "caído": no lo sabemos. Preguntamos y no pudo contestar (red, timeout, un error del proveedor).
      detalle: `${nombresDeCanales(sinRespuesta)}: le preguntamos al proveedor por el estado y no pudo contestar. No sabemos si el canal anda.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: masViejaConocida(sinRespuesta.map(fechaChequeo)),
    });
  }

  // Entrante: un canal sin plazo de gracia vencido no tuvo tiempo de recibir nada ni de que Meta confirmara el webhook.
  const graciaMs = SILENCIO_ENTRANTE_HORAS * HORA;
  const graciaHandshakeMs = HANDSHAKE_GRACIA_HORAS * HORA;
  // Un canal que no recibe (según la API) no puede "callar". Y si el chequeo vigente dice que no pudimos llegar a él
  // (DESCONECTADO / FALLA_INTERNA), "nunca recibió nada" no es un hallazgo aparte: ya hay otra alerta para la misma
  // causa y una sola cosa que hacer. Y con la medición RANCIA (la sonda no midió) no sabemos si es alcanzable: la
  // alerta de la sonda ya lo dice, así que no se suma además "nunca recibió" en cada canal de cada empresa: cuando no
  // sabemos nada corresponde menos ruido, no más (M1 de la revisión final).
  const alcanzable = (c: CanalTablero) =>
    !c.chequeo.rancio && c.chequeo.estado !== "DESCONECTADO" && c.chequeo.estado !== "FALLA_INTERNA" && !sinRespuesta.includes(c) && !credencialRechazada(c);
  const candidatos = f.canales.filter((c) => c.recibe_entrantes && alcanzable(c));
  // Sin handshake REGISTRADO y sin ningún entrante: con un entrante hay evidencia de que el webhook funciona, y `NULL` en
  // `webhook_verificado_en` es "no lo registramos" (la columna no tuvo backfill), no "Meta no confirmó". No vale para los de página.
  const sinHandshake = candidatos.filter((c) => edad(c.creado_en) >= graciaHandshakeMs && PROVEEDORES_CON_SUSCRIPCION.has(c.proveedor) && c.webhook_verificado_en === null && (c.ultimo_entrante_en === null || PROVEEDORES_DE_PAGINA.has(c.proveedor)));
  const maduros = candidatos.filter((c) => edad(c.creado_en) >= graciaMs);
  const nunca = maduros.filter((c) => !sinHandshake.includes(c) && c.ultimo_entrante_en === null);
  const dejaron = maduros.filter((c) => !sinHandshake.includes(c) && c.ultimo_entrante_en !== null && edad(c.ultimo_entrante_en) >= graciaMs);
  if (sinHandshake.length > 0) {
    alertas.push({
      ...base,
      clase: "entrante",
      severidad: "media",
      titulo: `${plural(sinHandshake.length, "canal", "canales")} de Meta de ${f.nombre} sin registro de handshake`,
      detalle: `${nombresDeCanales(sinHandshake)}: no tenemos registro de que Meta haya confirmado el webhook, así que quizá no pueda avisar de los mensajes que llegan. Los canales creados antes de que empezáramos a guardarlo aparecen así: verificá este canal.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: masViejo(sinHandshake.map((c) => c.creado_en)),
    });
  }
  if (nunca.length + dejaron.length > 0) {
    const mudos = [...nunca, ...dejaron];
    const titulo =
      dejaron.length === 0
        ? `${nunca.length === 1 ? "Un canal" : `${nunca.length} canales`} de ${f.nombre} nunca recibió un mensaje`
        : nunca.length === 0
          ? `${dejaron.length === 1 ? "Un canal" : `${dejaron.length} canales`} de ${f.nombre} dejó de recibir mensajes`
          : `${mudos.length} canales de ${f.nombre} no están recibiendo mensajes`;
    alertas.push({
      ...base,
      clase: "entrante",
      severidad: "media",
      titulo,
      detalle: `${nombresDeCanales(mudos)}: ${SILENCIO_ENTRANTE_HORAS} horas o más sin ningún mensaje entrante.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: masViejo([...nunca.map((c) => c.creado_en), ...dejaron.map((c) => c.ultimo_entrante_en as string)]),
    });
  }

  // Atascos. `desde` viene del tablero tal cual: si el contador llega sin fecha es `null` (no se inventa "desde hoy").
  const fecha = (d: string | null) => d;
  if (f.mensajes_sin_despachar > 0) {
    const n = f.mensajes_sin_despachar;
    alertas.push({
      ...base,
      clase: "sin-despachar",
      severidad: "alta",
      titulo: `${plural(n, "mensaje", "mensajes")} de ${f.nombre} ${n === 1 ? "no salió" : "no salieron"} de acá`,
      detalle: "Es un error nuestro: el mensaje quedó sin despachar y el cliente no tiene la culpa.",
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: fecha(f.mensajes_sin_despachar_desde),
    });
  }
  if (f.mensajes_sin_acuse > 0) {
    const n = f.mensajes_sin_acuse;
    alertas.push({
      ...base,
      clase: "sin-acuse",
      severidad: "media",
      titulo: `${plural(n, "mensaje", "mensajes")} de ${f.nombre} sin acuse del proveedor`,
      detalle: `El proveedor ${n === 1 ? "lo aceptó" : "los aceptó"} y no volvió a avisar si ${n === 1 ? "llegó" : "llegaron"}.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: fecha(f.mensajes_sin_acuse_desde),
    });
  }
  if (f.mensajes_trabados_en_enviado > 0) {
    const n = f.mensajes_trabados_en_enviado;
    alertas.push({
      ...base,
      clase: "trabados",
      severidad: "media",
      titulo: `${plural(n, "mensaje", "mensajes")} de ${f.nombre} ${n === 1 ? "quedó trabado" : "quedaron trabados"} en ENVIADO`,
      detalle: "Salieron de acá y su estado no volvió a avanzar: el problema está entre nosotros y el proveedor, no del cliente. Revisar nuestros logs y el estado del proveedor.",
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      desde: fecha(f.mensajes_trabados_en_enviado_desde),
    });
  }
  if (f.entregas_estancadas > 0) {
    const n = f.entregas_estancadas;
    alertas.push({
      ...base,
      clase: "entregas",
      severidad: "alta",
      titulo: `${plural(n, "aviso", "avisos")} a ${f.nombre} ${n === 1 ? "lleva" : "llevan"} sin avanzar`,
      detalle: "Es un error nuestro: la entrega no avanza. Lleva tiempo pendiente y no hubo un intento reciente.",
      accion: { texto: "Ver entregas", href: `/empresas/${f.id}/entregas` },
      desde: fecha(f.entregas_estancadas_desde),
    });
  }

  if (f.costos_asientos_fallidos > 0) {
    const n = f.costos_asientos_fallidos;
    alertas.push({
      ...base,
      clase: "libro-costos",
      severidad: "alta",
      titulo: `${plural(n, "cobro", "cobros")} de Meta de ${f.nombre} ${n === 1 ? "quedó" : "quedaron"} fuera del libro de costos`,
      detalle: "Es un error nuestro: el libro rechazó el asiento varias veces y ya no lo reintenta. El gasto no está contado hasta que se corrija la causa y se reintente.",
      accion: { texto: "Ver costos", href: `/empresas/${f.id}/costos` },
      desde: fecha(f.costos_asientos_fallidos_desde),
    });
  }

  // Tasa de fallos: con piso de volumen.
  // La supresión de `tasa` por una credencial rechazada es por ATRIBUIBILIDAD, no por severidad: con UN solo canal en la empresa
  // y ese canal rechazado, la tasa de la empresa ES la de ese canal (una causa, una acción: renovar la credencial) y dos filas
  // serían fatiga. Con dos o más canales la tasa dice algo que la otra alerta no dice (cuánto del total se cae) y no se tapa.
  const tasaEsDeLaCredencial = f.canales.length === 1 && credencialRechazada(f.canales[0]);
  const nivelTasa = tasaEsDeLaCredencial ? null : nivelDeTasa(f);
  if (nivelTasa) {
    const pct = Math.floor((f.mensajes_fallados_24h * 100) / f.mensajes_enviados_24h);
    alertas.push({
      ...base,
      clase: "tasa",
      severidad: nivelTasa,
      titulo: `El ${pct}% de los mensajes de ${f.nombre} fallaron en las últimas 24 h`,
      detalle: `${entero(f.mensajes_fallados_24h)} de ${entero(f.mensajes_enviados_24h)} mensajes salientes en las últimas 24 h.`,
      accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
      // Sin `desde`: es una ventana móvil, no un evento con inicio. El texto ya dice "24 h"; una fecha suelta ("Medido desde
      // el 28 nov") se leería como "desde ayer" y no es cuándo empezó nada.
      desde: null,
    });
  }

  // Incompleta: UNA por empresa y de la severidad más baja. Es un estado, no un evento: en un despliegue joven la
  // cumplen casi todas, así que nunca puede ser alta. El texto dice QUÉ falta (§2.6 del diseño).
  if (edad(f.creado_en) >= EMPRESA_INCOMPLETA_DIAS * DIA) {
    const sinCanal = f.canales.length === 0;
    const sinPersonas = f.personas === 0;
    if (sinCanal || sinPersonas) {
      const falta = sinCanal && sinPersonas ? "le faltan un canal y personas" : sinCanal ? "le falta un canal" : "le faltan personas";
      alertas.push({
        ...base,
        clase: "incompleta",
        severidad: "media",
        titulo: `A ${f.nombre} ${falta}`,
        detalle: `Sigue sin terminar de configurarse desde que se creó.`,
        accion: sinCanal
          ? { texto: "Agregar canal", href: `/empresas/${f.id}/canales` }
          : { texto: "Agregar personas", href: `/empresas/${f.id}/personas` },
        desde: f.creado_en,
      });
    }
  }
  return alertas;
}

export function calcularAlertas(filas: FilaTablero[], ahora: Date = new Date()): Alerta[] {
  const alertas: Alerta[] = [];

  // Un sondeo rancio es del SISTEMA, no de una empresa: una sola alerta aunque sean cien canales. Se mira en TODAS
  // las filas (también la del operador: la sonda no es de ninguna empresa) y va primero para que, a igual severidad,
  // ordene antes que cualquier empresa.
  const rancios = filas.flatMap((f) => f.canales.filter((c) => c.chequeo.rancio));
  if (rancios.length > 0) {
    alertas.push({
      clase: "sonda",
      severidad: "alta",
      titulo: `No hay una medición reciente de ${plural(rancios.length, "canal", "canales")}`,
      detalle: "La sonda dejó de medir: el estado de esos canales no es de ahora y no se puede dar por bueno. Revisar que el sondeo esté corriendo.",
      accion: { texto: "Ver empresas", href: "/empresas" },
      empresaId: null,
      // Si ningún canal tiene fecha de medición no se sabe desde cuándo: `null`. NUNCA la fecha de creación del canal.
      desde: masViejaConocida(rancios.map((c) => c.chequeo.en)),
    });
  }

  for (const f of filas) {
    const sinResolver = f.borrados_sin_resolver ?? 0;
    if (sinResolver > 0) {
      alertas.push({
        clase: "borrados",
        severidad: "alta",
        titulo: `${f.nombre} tiene ${plural(sinResolver, "pedido", "pedidos")} de borrado sin resolver`,
        detalle: `Alguien pidió que se borren sus datos hace más de 7 días y la empresa no lo confirmó ni lo rechazó. Hablá con su administrador.`,
        accion: { texto: "Ver la empresa", href: `/empresas/${f.id}` },
        empresaId: f.id,
        desde: f.borrados_sin_resolver_desde ?? null,
      });
    }
    // La empresa del propio operador no es un cliente: nunca tendrá canales ni mensajes de clientes, y alertarlo
    // sería una alerta permanente e inaccionable (fatiga). Sigue en la tabla; sólo no alerta.
    if (f.es_operador_propio) continue;
    // Una empresa SUSPENDIDA está apagada a propósito: no le falta nada, la apagó el operador. Pedirle que complete su
    // alta ("Agregar canal") es una acción que nadie va a hacer (en la base real, 2 de 33 `incompleta`), y sus canales
    // caídos, su silencio y su tasa son consecuencia de la suspensión, no un problema. Ninguna clase alerta por ella: ni
    // siquiera las entregas o los mensajes atascados, que quedaron así porque se la suspendió y no se resuelven con un
    // botón. Sigue en la tabla de empresas (con su cartel "Suspendida"); lo único que no hace es alertar. La sonda sí
    // cuenta sus canales: la medición vencida es del sistema, no de la empresa.
    if (f.estado === "SUSPENDIDO") continue;
    const pct = porcentajeDeTecho(f.mensajes_enviados, f.techo_mensual);
    const nivel = pct === null ? null : nivelDeTecho(pct);
    if (pct !== null && nivel !== null) {
      alertas.push({
        clase: "techo",
        severidad: nivel,
        titulo:
          nivel === "alta"
            ? `${f.nombre} llegó al ${pct}% de su techo mensual`
            : `${f.nombre} consumió el ${pct}% de su techo mensual`,
        detalle: `${entero(f.mensajes_enviados)} de ${entero(f.techo_mensual as number)} mensajes este mes.`,
        accion: { texto: "Ampliar techo", href: `/consumo?empresa=${f.id}` },
        empresaId: f.id,
        desde: null, // un contador mensual, no un evento: no tiene "desde" y no se le inventa (ver `Alerta.desde`)
      });
    }

    if (f.entregas_rendidas_sin_resolver > 0) {
      const sin = f.entregas_rendidas_sin_resolver;
      const hoy = f.entregas_rendidas;
      const cifraSin = sin === 1 ? "1 entrega sin resolver" : `${entero(sin)} entregas sin resolver`;
      const cifraHoy = hoy === 0 ? "ninguna nueva hoy" : hoy === 1 ? "1 se rindió hoy" : `${entero(hoy)} se rindieron hoy`;
      alertas.push({
        clase: "entregas",
        severidad: "alta",
        titulo: `Los avisos a ${f.nombre} no están llegando`,
        detalle: `${cifraSin}, ${cifraHoy}. Ya agotaron los reintentos.`,
        accion: { texto: "Ver webhooks", href: `/empresas/${f.id}/webhooks` },
        empresaId: f.id,
        desde: f.entregas_rendidas_sin_resolver_desde,
      });
    }

    // `canal` y `tasa` avisan de la MISMA causa (mensajes fallidos) y miran la MISMA ventana (24 h). El diseño §2.5 lo dice
    // textual: "Hoy un fallo suelto y un 90 % de fallos son la misma alerta. Uno es ruido y el otro es una emergencia."
    // Por eso manda la TASA:
    //  - cuando la tasa dispara, `canal` se suprime para esa empresa (una fila, no dos por la misma causa) y la
    //    severidad es la de la tasa: una caída total de hoy ya no queda sin aviso en alta;
    //  - cuando la tasa NO dispara, `canal` sigue existiendo, en media y nunca en alta, por dos razones que ya no tienen
    //    que ver con la ventana: (a) bajo el piso de mensajes una tasa no significa nada y un fallo suelto es información;
    //    (b) la tasa es de la EMPRESA y `canal` es de UN canal: uno que no funciona entre varios sanos queda diluido bajo
    //    el umbral (1 de 3 canales caídos = 10 %) y sin `canal` nadie sabría cuál mirar. Cuando la tasa sí dispara, esa
    //    información ya no suma: se suprime.
    // Un canal con la credencial rechazada ya tiene su alerta (los mensajes fallan POR eso): una fila por causa.
    const rotos = f.canales.filter((c) => c.fallando && !credencialRechazada(c));
    if (rotos.length > 0 && nivelDeTasa(f) === null) {
      const nombres = nombresDeCanales(rotos);
      alertas.push({
        clase: "canal",
        severidad: "media",
        titulo: rotos.length === 1 ? `Un canal de ${f.nombre} está fallando` : `${rotos.length} canales de ${f.nombre} están fallando`,
        detalle: `Mensajes fallidos en las últimas 24 horas por ${nombres}.`,
        accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
        empresaId: f.id,
        desde: masViejaConocida(rotos.map((c) => c.fallando_desde)),
        desdeRotulo: "Primer fallo visto el", // la ventana es de 24 h: no es cuándo empezó el problema
      });
    }

    alertas.push(...alertasDeSilencio(f, ahora));
  }

  // `sort` es estable: dentro de cada severidad queda el orden del tablero (por nombre).
  return alertas.sort((a, b) => Number(b.severidad === "alta") - Number(a.severidad === "alta"));
}

export type GrupoAlertas = {
  empresaId: string | null;
  nombre: string;
  /**
   * El identificador humano único de la empresa, o `null` para el grupo de la sonda ("El servicio",
   * que no es una empresa).
   *
   * **No es decoración: el nombre solo no alcanza para saber a quién llamar.** Dos clientes pueden
   * llamarse igual, y en la base de desarrollo ya hay tres empresas llamadas "Colas SA" y dos
   * "Activo SA". Con el nombre solo, el operador ve encabezados idénticos y la agrupación falla en lo
   * único que existe para contestar: *qué* empresa está rota.
   */
  slug: string | null;
  alertas: Alerta[];
  peor: "alta" | "media";
};

/**
 * Una lista plana intercala las alertas de empresas distintas y tapa lo que importa: que ESTA empresa está en
 * llamas. Agrupa por empresa (el nombre y el slug salen del tablero, no se copian en cada alerta); la que está
 * peor primero y, a igual severidad, el orden en que llegaron. La sonda (`empresaId: null`) es su propio grupo,
 * "El servicio".
 */
export function agruparPorEmpresa(alertas: Alerta[], filas: FilaTablero[]): GrupoAlertas[] {
  const grupos = new Map<string | null, GrupoAlertas>();
  for (const a of alertas) {
    let g = grupos.get(a.empresaId);
    if (!g) {
      const fila = a.empresaId === null ? undefined : filas.find((f) => f.id === a.empresaId);
      const nombre = a.empresaId === null ? "El servicio" : (fila?.nombre ?? a.empresaId);
      g = { empresaId: a.empresaId, nombre, slug: fila?.slug ?? null, alertas: [], peor: "media" };
      grupos.set(a.empresaId, g);
    }
    g.alertas.push(a);
    if (a.severidad === "alta") g.peor = "alta";
  }
  const rango = (g: GrupoAlertas) => Number(g.peor === "alta");
  const ordenados = [...grupos.values()].sort((a, b) => rango(b) - rango(a));
  for (const g of ordenados) g.alertas.sort((a, b) => Number(b.severidad === "alta") - Number(a.severidad === "alta"));
  return ordenados;
}

/**
 * Las empresas (NO las alertas) que necesitan algo: alimenta el encabezado de "Hoy" y el orden de la tabla. La
 * alerta de la sonda (`empresaId` null) no es una empresa con problema: no cuenta ni reordena.
 */
export function empresasConAlerta(alertas: Alerta[]): Set<string> {
  return new Set(alertas.flatMap((a) => (a.empresaId === null ? [] : [a.empresaId])));
}
