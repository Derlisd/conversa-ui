import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { porcentajeDeTecho, type CanalTablero } from "./alertas";
import { apiFetch, ErrorApi } from "./api";
import { DIAS_DEL_BOT, RUBROS_DEL_BOT } from "./bot-constantes";

/** Donde vive el panel del tenant. Una sola fuente: el login y el 404 de la consola de operador mandan acá. */
export const RUTA_DEL_PANEL = "/mi-empresa";

/** Donde trabaja el AGENTE (y a donde entra): no tiene acceso al panel. */
export const RUTA_DE_LA_BANDEJA = "/bandeja";

/**
 * Respuesta de `GET /mi-empresa`. `techo_mensual` viene TAL CUAL de la columna: `null` o `0` son ilimitado
 * (`esIlimitado` en la API). La API no calcula porcentajes: los interpreta la pantalla (`BarraDeTecho`).
 */
export type MiEmpresa = {
  id: string;
  nombre: string;
  slug: string;
  estado: "ACTIVO" | "SUSPENDIDO";
  techo_mensual: number | null;
  consumo_del_mes: number;
};

/**
 * Cuántos mensajes se pasó del techo, o `null` si no se pasó o no hay techo. Es el medio por el que el panel dice el
 * exceso, porque la barra se topea al 100 % (el tope es del dibujo, no del dato). No interpreta el techo: lo que
 * es ilimitado (`null` o `0`) lo decide `porcentajeDeTecho`, la única lectura; acá se resta, nada más.
 */
export function excesoDeTecho(enviados: number, techo: number | null): number | null {
  if (techo === null || porcentajeDeTecho(enviados, techo) === null) return null;
  const exceso = enviados - techo;
  return exceso > 0 ? exceso : null;
}

/**
 * **El único lugar donde vive el 403 -> `/sin-acceso`** (ruling P2-G): la API responde 403 (no 404) a quien es de la empresa
 * pero no tiene el rol (`RolGuard`: el `AGENTE`, o el ADMIN al que le bajaron el rol con la sesión viva). Con sesión viva eso
 * significa "esta persona no tiene acceso al panel de su empresa". Un 401 (token vencido) NO se confunde con eso: se propaga.
 * Lo usan las lecturas de abajo (`leerDelPanel`) y las acciones destructivas (`lib/accion-destructiva.ts`).
 */
export function irASinAccesoSi403(error: unknown): void {
  if (error instanceof ErrorApi && error.status === 403) redirect("/sin-acceso");
}

/** Lee de la empresa de la sesión. 403 = la persona no tiene el rol (`RolGuard`): `/sin-acceso`. */
async function leerDelPanel<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    irASinAccesoSi403(error);
    throw error;
  }
}

/**
 * Lee una SECCIÓN del panel (canales, llaves, hosts, webhooks). Además del 403, un 401 lleva a `/mi-empresa` (deuda 33):
 * con la sesión todavía viva para la consola (`leerSesion` ya miró el `exp`), un 401 de una sección significa que la API
 * no la deja pasar — el caso que importa es la empresa SUSPENDIDA, cuya sesión sólo abre `GET /mi-empresa`, y esa pantalla
 * dice por qué. Sin esto, la persona veía "no pudimos leer los datos", que la manda a reintentar algo que nunca va a andar.
 *
 * `/mi-empresa` NO hace esto (usa `leerDelPanel`): un 401 ahí se propaga, así que no hay bucle. Si la causa del 401 es otra
 * (le quitaron la membresía), termina en la pantalla de error de siempre, igual que antes.
 */
async function leerSeccionDelPanel<T>(ruta: string): Promise<T> {
  try {
    return await leerDelPanel<T>(ruta);
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 401) redirect(RUTA_DEL_PANEL);
    throw error;
  }
}

/** `GET /mi-empresa`. Espejo de `leerColeccionDeOperador` (ruling P2-G): ver `irASinAccesoSi403`. Un 401 se propaga (ver `leerSeccionDelPanel`). */
export const leerMiEmpresa = () => leerDelPanel<MiEmpresa>("/mi-empresa");

/** Un canal tal como lo ve su dueño (`GET /mi-empresa/canales`): sin credenciales ni verify token, nunca. */
export type CanalDelPanel = CanalTablero & {
  identificador: string;
  credencial_modo: "TENANT" | "PLATAFORMA";
  /**
   * La respuesta a "¿le ofrezco el botón a ESTE canal?": proveedor renovable Y modo que no sea PLATAFORMA. La decide la
   * API; la consola no tiene una lista propia de proveedores.
   */
  renovable: boolean;
  /** Las claves que el proveedor necesita (también para un canal no renovable: es un hecho del conector). */
  credenciales_requeridas: string[];
  /** De esas, las que al renovar pueden quedar vacías: la API conserva la guardada. */
  credenciales_conservables: string[];
};

/** `GET /mi-empresa/canales`: los canales de la empresa de la sesión, con lo que midió la sonda. */
export const leerMisCanales = () => leerSeccionDelPanel<CanalDelPanel[]>("/mi-empresa/canales");

/** Lo que hay que pegar en Meta para que un número propio reciba mensajes. */
export const leerAvisosDeMiCanal = (canalId: string) => leerSeccionDelPanel<{ url: string | null; token: string }>(`/mi-empresa/canales/${canalId}/avisos`);

/**
 * Lo que la API manda de una llave (`ApiKeyPublica`): `key_prefix` es lo único que identifica la llave en pantalla; el
 * hash y el secreto en claro NO viajan nunca. Las revocadas siguen en la lista, con `revocada_en`.
 */
export type LlaveDelPanel = {
  id: string;
  nombre: string;
  key_prefix: string;
  scopes: string[];
  tipos_canal: string[];
  ultimo_uso_en: string | null;
  revocada_en: string | null;
  creado_en: string;
};

export type RolDePersona = "ADMIN" | "AGENTE";

/** Una persona de la empresa (`GET /mi-empresa/personas`). */
export type PersonaDelPanel = {
  usuario_id: string;
  email: string;
  rol: RolDePersona;
  alta: string;
  bloqueada: boolean;
  ultimo_ingreso: string | null;
};

/** Sobre de los listados paginados de la API (`q`, `pagina`, `tamanio`, `orden`, `dir`). */
export type PaginaDeLaApi<T> = { items: T[]; total: number; pagina: number; tamanio: number };

/** Lo que la pantalla de equipo le pide a la API. `rol` vacío = todos. */
export type ConsultaDePersonas = { q: string; rol: RolDePersona | ""; pagina: number; tamanio: number };

/** Un host del allowlist de salida. La API también manda `tenant_id`: no se tipa porque la pantalla no lo usa. */
export type HostDelPanel = { id: string; host: string; creado_en: string };

/**
 * Un endpoint de webhook saliente tal como lo ve su dueño. **No tiene `baja_por` ni `baja_motivo`, y no es un olvido**: la
 * API no los manda (los escribió un operador nuestro, y el panel no los lee). Si algún día aparecieran acá, que la
 * pantalla los muestre tiene que ser una decisión, no un efecto de tiparlos.
 */
export type WebhookDelPanel = {
  id: string;
  url: string;
  eventos: string[];
  activo: boolean;
  creado_en: string;
  entregas: { pendientes: number; rendidas: number; canceladas: number };
  baja_en: string | null;
};

/** Qué llaves lista `GET /api-keys?estado=`. Siempre se manda: la API sin `estado` da sólo las activas, pero que lo diga el pedido y no el defecto. */
export type EstadoDeLlaves = "activas" | "revocadas" | "todas";
export const leerMisLlaves = (estado: EstadoDeLlaves = "activas") => leerSeccionDelPanel<LlaveDelPanel[]>(`/api-keys?estado=${estado}`);
/** `GET /mi-empresa/personas` (sólo ADMIN: el AGENTE recibe 403 y va a `/sin-acceso`). Sólo manda los filtros que tienen valor. */
export function leerMisPersonas(c: ConsultaDePersonas) {
  const query = new URLSearchParams();
  if (c.q) query.set("q", c.q);
  if (c.rol) query.set("rol", c.rol);
  query.set("pagina", String(c.pagina));
  query.set("tamanio", String(c.tamanio));
  return leerSeccionDelPanel<PaginaDeLaApi<PersonaDelPanel>>(`/mi-empresa/personas?${query}`);
}
export const leerMisHosts = () => leerSeccionDelPanel<HostDelPanel[]>("/hosts-permitidos");
export const leerMisWebhooks = () => leerSeccionDelPanel<WebhookDelPanel[]>("/mi-empresa/webhooks-salientes");

export { DIAS_DEL_BOT, RUBROS_DEL_BOT };
export type DiaDelBot = (typeof DIAS_DEL_BOT)[number];
export type HorarioDelBot = Partial<Record<DiaDelBot, { desde: string; hasta: string }[]>>;
export type RubroDelBot = (typeof RUBROS_DEL_BOT)[number];
export type HerramientaDelBot = { nombre: string; etiqueta: string; descripcion: string; requiere: string[]; disponible: boolean };
/** `GET/PUT /panel/bot`: `erp_vinculado` y `disponible` los calcula la API; el bot se puede activar sin ERP. */
export type BotDelPanel = {
  activo: boolean;
  rubro: RubroDelBot;
  instrucciones: string;
  informacion: string;
  horario: HorarioDelBot;
  herramientas: string[];
  herramientas_disponibles: HerramientaDelBot[];
  erp_vinculado: boolean;
  /** Pedidos por cliente en 24 h por el chat (1–20). Una API vieja no lo manda: se toma como 3. */
  max_pedidos_24h?: number;
  /** Fotos de productos por respuesta (0–5). Una API vieja no lo manda: no se muestra el campo y no se envía. */
  max_fotos?: number;
  /** Qué datos pide el bot al cliente nuevo. Una API vieja no lo manda: se toma el valor por defecto y no se envía. */
  datos_cliente?: DatosClienteDelBot;
  /** Medio de pago (y forma online) que el bot recomienda. Una API vieja no lo manda: se toma «ninguno» y no se envía. */
  pago_sugerido?: PagoSugeridoDelBot;
  /** Lo que el bot puede hacer con cada habilidad. Una API vieja no lo manda. */
  habilidades?: HabilidadesGuardadas;
  /** Habilidades configurables, con el requisito que falta. Una API vieja no lo manda: no se muestra nada y no se envía `habilidades`. */
  habilidades_disponibles?: HabilidadDelBot[];
  /** Reglas propias, en orden. Una API vieja no las manda: no se muestra la tarjeta y no se envían. */
  reglas?: import("./reglas-bot").ReglaDelBot[];
  reglas_equipos?: import("./reglas-bot").EquiposParaReglas;
  /** Cómo suena el bot. Una API vieja no la manda: no se muestra la tarjeta y no se envía. */
  personalidad?: import("./personalidad-bot").PersonalidadDelBot;
};
export type LibertadDelBot = "INFORMA" | "PROPONE" | "HACE";
export type HabilidadesGuardadas = Record<string, { activa: boolean; libertad: LibertadDelBot }>;
export type HabilidadDelBot = {
  clave: string;
  nombre: string;
  libertades: LibertadDelBot[];
  falta: { codigo: "REQUIERE_HABILIDAD" | "REQUIERE_SEGUIMIENTO" | "REQUIERE_ERP" | "VALIDADOR_LIMITADO" | "VALIDADOR_BAJO"; mensaje: string } | null;
};
export type FacturaDelBot = "si_pide" | "preguntar";
export type UbicacionDelBot = "no" | "pedir" | "obligatoria";
export type DatosClienteDelBot = { cedula: boolean; factura: FacturaDelBot; ubicacion: UbicacionDelBot };
export type MetodoOnlineDelBot = "qr" | "tarjeta" | "billetera";
export type PagoSugeridoDelBot = { medio_id: string | null; metodo: MetodoOnlineDelBot | null };
/** Un medio de pago de la tienda (`GET /panel/bot/pagos`). `metodos` sólo viene en los online. */
export type MedioDePagoDeLaTienda = { id: string; nombre: string; tipo: "online" | "manual"; metodos?: (MetodoOnlineDelBot | "transferencia")[] };
export type FuncionDelBot = { clave: string; nombre: string; descripcion: string; instrucciones: string; herramientas: string[]; sugerida: boolean };
export type DatoDelNegocio = { clave: string; etiqueta: string; ejemplo: string; funciones: string[]; fuente?: "horario" | "pagos" | "entregas" };
export type PlantillaDelBot = { nombre: string; instrucciones: string; herramientas: string[]; informacion: string; base: string; funciones: FuncionDelBot[]; datos: DatoDelNegocio[]; reglas?: import("./reglas-bot").ReglaSugerida[] };
export const leerMiBot = () => leerSeccionDelPanel<BotDelPanel>("/panel/bot");
export const leerPagosDelBot = () => leerSeccionDelPanel<{ pagos: MedioDePagoDeLaTienda[]; entregas?: string[] }>("/panel/bot/pagos");
export const leerPlantillasDelBot = () => leerSeccionDelPanel<Partial<Record<RubroDelBot, PlantillaDelBot>>>("/panel/bot/plantillas");

/** `GET /panel/integracion-crm`: la configuración de la integración con el CRM (cualquier miembro la lee, sólo ADMIN guarda). */
export const leerMiIntegracionCrm = () => leerSeccionDelPanel<import("./integracion-crm").IntegracionCrm>("/panel/integracion-crm");

/** `GET /panel/bot/aprender`: lo que el bot no supo responder. Mismos permisos que su configuración. */
export const leerLoQueNoSupo = () => leerSeccionDelPanel<import("./aprender").AprenderPanel>("/panel/bot/aprender");

/** Cuántos cambios de la página esperan una decisión, para el menú. Solo lo sabe un ADMIN; ante cualquier falla, 0: el menú nunca se rompe. */
export async function cambiosPorDecidir(): Promise<number> {
  try {
    const n = (await apiFetch<{ cambios?: unknown }>("/panel/bot/aprender/resumen"))?.cambios;
    return typeof n === "number" ? n : 0;
  } catch (error) {
    unstable_rethrow(error);
    return 0;
  }
}

/** `GET /panel/bot/guia`: la guía de venta del bot. Mismos permisos que su configuración. */
export const leerMiGuiaDeVenta = () => leerSeccionDelPanel<import("./guia-venta").GuiaDeVenta>("/panel/bot/guia");
