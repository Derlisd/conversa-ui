import "server-only";
import { notFound, redirect } from "next/navigation";
import { apiFetch, ErrorApi } from "./api";
import { RUTA_DEL_PANEL, type BotDelPanel, type MedioDePagoDeLaTienda, type PlantillaDelBot, type RubroDelBot } from "./panel";
import type { FilaTablero } from "./alertas";
import { inicioDeMes } from "./formato";
import type { RuteoDeEmpresa } from "./ruteo-tipos";
import { comoPagina, consultaParaApi, type Consulta, type Pagina } from "./listado";

/**
 * Un 429 de la API es el throttle de `/operador/*`: por D-C TODA la consola sale por una IP y un bucket, así que
 * una ráfaga lo agota. Sin esto el rojo caía en `error.tsx` ("No pudimos leer los datos"), que por diseño no dice
 * por qué (el mensaje de un error de servidor no llega al cliente en producción) y mandaba a buscar la causa en
 * la API o en la base. `/limite` nombra el throttle con palabras fijas.
 */
export function sinCupo(error: unknown): void {
  if (error instanceof ErrorApi && error.status === 429) redirect("/limite");
}

/**
 * Ruling P2-G: la consola se entera de que una persona NO es operadora por el
 * 404. El JWT no lo dice (los guards de la API resuelven al operador contra la
 * base, y un claim sería decorativo y quedaría viejo el día que se revoque el
 * acceso), así que **un 404 de `/operador/...` con sesión viva** significa "esta
 * persona no es operadora" y va al panel de su empresa (`RUTA_DEL_PANEL`); si
 * tampoco es `ADMIN`, el panel le responde 403 y `leerMiEmpresa` la manda a `/sin-acceso`. Sin esto, quien
 * escribe `/hoy` a mano ve una pantalla en blanco que se lee como "se rompió".
 *
 * Por qué es seguro leer el 404 así: la sesión ya se juzgó por la cookie
 * (`leerSesion()` en el layout, R8). Un token vencido nunca llega acá — sería
 * indistinguible de "no existe" y por eso no se usa el status para decidirlo.
 *
 * **Sólo para llamadas de colección** (`/operador/tablero`, `/operador/empresas`),
 * que para un operador nunca dan 404. Una llamada a un recurso concreto
 * (`/operador/empresas/:id/...`) SÍ da 404 legítimo para un operador cuando el
 * id no existe o es de otra empresa: esa no debe mandar a `/sin-acceso`.
 */
export async function leerColeccionDeOperador<T>(ruta: string): Promise<T> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) redirect(RUTA_DEL_PANEL);
    throw error;
  }
}

/**
 * Una fila por empresa, todas, sin paginar: las alertas no se pueden calcular
 * sobre una página.
 *
 * Ruling P2-I: `desde` = 00:00 del día 1 del mes corriente (Asunción), `hasta` =
 * ahora. Sólo afecta a `mensajes_enviados`/`mensajes_fallados`; las alertas de
 * entregas y canal son siempre de 24 h.
 */
export function leerTablero(ahora: Date = new Date()): Promise<FilaTablero[]> {
  const consulta = new URLSearchParams({ desde: inicioDeMes(ahora).toISOString(), hasta: ahora.toISOString() });
  return leerColeccionDeOperador<FilaTablero[]>(`/operador/tablero?${consulta}`);
}

/** La fila del tablero de UNA empresa (`GET /operador/tablero?tenant_id=`): la API calcula sólo esa, no la de todas. */
export async function leerFilaTablero(tenantId: string, ahora: Date = new Date()): Promise<FilaTablero | null> {
  const consulta = new URLSearchParams({ tenant_id: tenantId, desde: inicioDeMes(ahora).toISOString(), hasta: ahora.toISOString() });
  const filas = await leerColeccionDeOperador<FilaTablero[]>(`/operador/tablero?${consulta}`);
  return filas.find((f) => f.id === tenantId) ?? null;
}

/** `GET /operador/tablero` con `q`, `pagina` y `tamanio` (las empresas con alertas primero). */
export async function leerTableroPagina(consulta: Consulta, ahora: Date = new Date()): Promise<Pagina<FilaTablero>> {
  const p = consultaParaApi(consulta);
  p.set("desde", inicioDeMes(ahora).toISOString());
  p.set("hasta", ahora.toISOString());
  return comoPagina(await leerColeccionDeOperador<Pagina<FilaTablero> | FilaTablero[]>(`/operador/tablero?${p}`), consulta);
}

/** Una fila de `GET /operador/empresas`: la empresa y cuántos canales tiene. */
export type EmpresaListada = {
  id: string;
  nombre: string;
  slug: string;
  ruc: string | null;
  estado: "ACTIVO" | "SUSPENDIDO";
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  cantidad_canales: number;
};

/** `GET /operador/empresas` paginado en el servidor (búsqueda, filtros `estado`/`canales`, orden). */
export async function leerEmpresasPagina(consulta: Consulta): Promise<Pagina<EmpresaListada>> {
  const crudo = await leerColeccionDeOperador<Pagina<EmpresaListada> | EmpresaListada[]>(`/operador/empresas?${consultaParaApi(consulta)}`);
  return comoPagina(crudo, consulta);
}

/** `GET /operador/empresas/:id`. */
export type EmpresaDetalle = EmpresaListada & {
  cantidad_personas: number;
  techo_mensual: number | null;
  /** Con la empresa suspendida: por qué y desde cuándo (ISO 8601); `null` si está activa. */
  suspension_motivo?: string | null;
  suspendido_en?: string | null;
};

/**
 * Recurso concreto: un 404 es legítimo (empresa que no existe o ajena) y NO manda a `/sin-acceso`. Quien llama ya
 * pasó por `leerSesion()` en el layout; los 404 de "no es operadora" los captura la colección de arriba.
 */
export async function leerEmpresa(tenantId: string): Promise<EmpresaDetalle> {
  if (!UUID.test(tenantId)) notFound();
  try {
    return await apiFetch<EmpresaDetalle>(`/operador/empresas/${tenantId}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Una fila de `GET /operador/empresas/:id/personas`. */
export type PersonaListada = {
  usuario_id: string;
  email: string;
  rol: "ADMIN" | "AGENTE";
  /** ISO 8601. */
  alta: string;
  bloqueada: boolean;
  ultimo_ingreso: string | null;
};

export async function leerPersonas(tenantId: string, consulta: Consulta): Promise<Pagina<PersonaListada>> {
  try {
    return comoPagina(await apiFetch<Pagina<PersonaListada> | PersonaListada[]>(`/operador/empresas/${tenantId}/personas?${consultaParaApi(consulta)}`), consulta);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

/** Una fila de `GET /operador/consumo`: una por empresa. */
export type FilaConsumo = {
  tenant_id: string;
  nombre: string;
  slug: string;
  enviados_mes: number;
  techo_mensual: number | null;
  porcentaje_techo: number | null;
};

export async function leerConsumoLista(consulta: Consulta): Promise<Pagina<FilaConsumo>> {
  return comoPagina(await leerColeccionDeOperador<Pagina<FilaConsumo> | FilaConsumo[]>(`/operador/consumo?${consultaParaApi(consulta)}`), consulta);
}

/** Una fila de `GET /operador/operadores`. */
export type OperadorListado = { usuario_id: string; email: string; bloqueado: boolean };

export async function leerOperadores(consulta: Consulta): Promise<Pagina<OperadorListado>> {
  return comoPagina(await leerColeccionDeOperador<Pagina<OperadorListado> | OperadorListado[]>(`/operador/operadores?${consultaParaApi(consulta)}`), consulta);
}

/**
 * Una fila de `GET /operador/empresas/:tenantId/canales` (`CanalPublicoFila` en la API): la forma
 * PÚBLICA de un canal. No lleva credenciales, ni `webhook_verify_token`, ni `tenant_id`: lo que
 * esta consola nunca pidió no puede mostrarlo por descuido.
 */
export type CanalListado = {
  id: string;
  tipo: string;
  proveedor: string;
  identificador: string;
  identificador_externo: string | null;
  credencial_modo: "TENANT" | "PLATAFORMA";
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  /** Baja lógica (spec consola-operable): un canal dado de baja no recibe ni envía; se puede reactivar. */
  dado_de_baja: boolean;
  baja_motivo: string | null;
  /** ISO 8601. */
  baja_en: string | null;
  /** La cuenta de Meta del canal (null = no informada): la pantalla de costos precarga el formulario con esto. */
  meta_zona_horaria?: string | null;
  meta_moneda?: string | null;
};

export type EstadoCanales = "activos" | "baja" | "todos";


/**
 * Recurso concreto: un 404 acá es legítimo (empresa que no existe o ajena) y NO manda a
 * `/sin-acceso`. Quien llama ya comprobó que la persona es operadora al leer la lista de empresas.
 */
export async function leerCanales(tenantId: string, estado: EstadoCanales = "activos"): Promise<CanalListado[]> {
  try {
    return await apiFetch<CanalListado[]>(`/operador/empresas/${tenantId}/canales?estado=${estado}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

export type PlantillaAviso = { clave: string; nombre: string; estado: string; categoria: string | null; motivo: string | null };

/** Estado de las plantillas de avisos de un canal Meta. Un fallo no tumba la pantalla de canales: devuelve `null`. */
export async function leerPlantillasAviso(tenantId: string, canalId: string): Promise<PlantillaAviso[] | null> {
  try {
    return await apiFetch<PlantillaAviso[]>(`/operador/empresas/${tenantId}/canales/${canalId}/plantillas-aviso`);
  } catch {
    return null;
  }
}

export type EstadoEntrega = "PENDIENTE" | "ENTREGADA" | "RENDIDA" | "CANCELADA";

/**
 * Una fila de `GET /operador/empresas/:tenantId/entregas` (`EntregaPublica` en la API), SIN el
 * `payload`: la API lo manda (es el cuerpo que se envió al tercero: texto de mensajes y teléfonos de
 * clientes finales) y esta consola no lo necesita ni lo muestra, así que el tipo ni lo nombra.
 */
export type EntregaListada = {
  id: string;
  webhook_id: string;
  evento: string;
  estado: EstadoEntrega;
  /** El contador autoritativo: se reinicia en cada reintento y puede ser mayor que las filas de `intentos_detalle`. */
  intentos: number;
  ultimo_error: string | null;
  ultimo_status: number | null;
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  entregado_en: string | null;
  /** Del más viejo al más nuevo; a lo sumo los últimos 50; `[]` (nunca null) si no hay registro. */
  intentos_detalle: { status: number | null; error: string | null; creado_en: string }[];
};

export type PaginaDeEntregas = { filas: EntregaListada[]; total: number };

/** Lo máximo que la API deja pedir por página (`ListarEntregasDto`). */
export const ENTREGAS_POR_PAGINA = 100;

/**
 * Recurso concreto: un 404 acá es legítimo (empresa ajena o inexistente) y NO manda a `/sin-acceso`.
 * Quien llama ya comprobó que la persona es operadora al leer la lista de empresas.
 */
export async function leerEntregas(
  tenantId: string,
  { estado, pagina, webhookId, desde, hasta }: { estado?: EstadoEntrega; pagina: number; webhookId?: string; desde?: string; hasta?: string },
): Promise<PaginaDeEntregas> {
  const consulta = new URLSearchParams({ tamanio: String(ENTREGAS_POR_PAGINA), pagina: String(pagina) });
  if (estado) consulta.set("estado", estado);
  if (webhookId) consulta.set("webhook_id", webhookId);
  if (desde) consulta.set("desde", desde);
  if (hasta) consulta.set("hasta", hasta);
  try {
    return await apiFetch<PaginaDeEntregas>(`/operador/empresas/${tenantId}/entregas?${consulta}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

/** Respuesta de `GET /operador/empresas/:tenantId/consumo`. `techo_mensual` `null` o `0`: ilimitado. */
export type Consumo = {
  enviados: number;
  techo_mensual: number | null;
  /** ISO 8601, tal como viaja por JSON. */
  periodo: { desde: string; hasta: string };
};

/**
 * Recurso concreto: un 404 acá es legítimo (empresa que no existe o ajena) y NO manda a `/sin-acceso`.
 * `enviados` cuenta los SALIENTES del rango **fallados incluidos**, la misma cifra que compara el tablero.
 */
export async function leerConsumo(tenantId: string, desde: Date, hasta: Date): Promise<Consumo> {
  const consulta = new URLSearchParams({ desde: desde.toISOString(), hasta: hasta.toISOString() });
  try {
    return await apiFetch<Consumo>(`/operador/empresas/${tenantId}/consumo?${consulta}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

/**
 * Una fila de `GET /operador/empresas/:tenantId/webhooks-salientes`. La API NO manda ningún secreto (hay un test
 * en la API que lo sostiene) y este tipo tampoco lo nombra: lo que la consola nunca pidió no puede mostrarlo.
 */
export type WebhookSaliente = {
  id: string;
  url: string;
  eventos: string[];
  activo: boolean;
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  entregas: { pendientes: number; rendidas: number; canceladas: number };
  /**
   * El registro de la baja de un endpoint inactivo; `null` si no se guardó. Se escribe UNA vez: dar de baja otra vez no lo
   * pisa. `baja_por` es el id del usuario (la API no hace join a usuarios): no es un nombre.
   */
  baja_por: string | null;
  baja_en: string | null;
  baja_motivo: string | null;
};

/** Recurso concreto: un 404 acá es legítimo (empresa ajena o inexistente) y NO manda a `/sin-acceso`. */
export async function leerWebhooksSalientes(tenantId: string): Promise<WebhookSaliente[]> {
  try {
    return await apiFetch<WebhookSaliente[]>(`/operador/empresas/${tenantId}/webhooks-salientes`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

/**
 * Da de baja un endpoint: lo apaga y pasa sus entregas PENDIENTES y RENDIDAS a CANCELADA, con autor, fecha y motivo
 * (los pone la API). Un error se propaga con su status: la Server Action elige qué decir.
 */
export function darDeBajaWebhook(tenantId: string, webhookId: string, motivo: string): Promise<{ entregas_canceladas: number }> {
  return apiFetch<{ entregas_canceladas: number }>(`/operador/empresas/${tenantId}/webhooks-salientes/${webhookId}/baja`, {
    method: "POST",
    body: JSON.stringify({ motivo }),
  });
}

/** Respuesta de `GET /operador/empresas/:tenantId/bandeja` (Chatwoot). Sin enlaces ni secretos: sólo el estado. */
export type Bandeja = {
  habilitada: boolean;
  cuenta_creada: boolean;
  administradores: { usuario_id: string; email: string; en_chatwoot: boolean }[];
};

/**
 * Recurso concreto: un 404 acá es legítimo (empresa ajena o inexistente). La API lee sólo la base de Conversa, así que
 * con Chatwoot caído esta pantalla sigue funcionando.
 */
export async function leerBandeja(tenantId: string): Promise<Bandeja> {
  try {
    return await apiFetch<Bandeja>(`/operador/empresas/${tenantId}/bandeja`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}

/** Dónde atiende la empresa: Chatwoot o la bandeja propia. `sin_tope`: nada frena su gasto de IA del mes. */
export type ModoBandeja = { modo: "CHATWOOT" | "CONECTA"; sin_tope?: boolean };

/**
 * `null` si la API todavía no lo tiene: la empresa ya se comprobó (`leerEmpresa`), así que un 404 es la ruta. Es una parte de la
 * pantalla: si no se pudo leer lo dice, y lo demás se ve igual.
 */
export async function leerModoBandeja(tenantId: string): Promise<ModoBandeja | "NO_SE_PUDO_LEER" | null> {
  try {
    const r = await apiFetch<ModoBandeja>(`/operador/empresas/${tenantId}/bandeja/modo`);
    return r?.modo === "CHATWOOT" || r?.modo === "CONECTA" ? r : null;
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) return null;
    if (error instanceof ErrorApi && error.status === 401) throw error;
    return "NO_SE_PUDO_LEER";
  }
}

export function cambiarModoBandeja(tenantId: string, modo: ModoBandeja["modo"]): Promise<ModoBandeja> {
  return apiFetch<ModoBandeja>(`/operador/empresas/${tenantId}/bandeja/modo`, { method: "PATCH", body: JSON.stringify({ modo }) });
}

/**
 * Pide el enlace de ingreso de un ADMIN. **Es un secreto**: quien llama lo muestra una vez y no lo guarda ni lo registra.
 * Un error se propaga con su status (la Server Action elige qué decir).
 */
export function generarEnlaceDeBandeja(tenantId: string, usuarioId: string): Promise<{ url: string }> {
  return apiFetch<{ url: string }>(`/operador/empresas/${tenantId}/bandeja/enlaces`, {
    method: "POST",
    body: JSON.stringify({ usuario_id: usuarioId }),
  });
}

/** Una lectura de recurso concreto del bot de la empresa (`/operador/empresas/:id/bot…`): 404 = empresa que no existe. */
async function leerDelBotDeEmpresa<T>(tenantId: string, sufijo: string): Promise<T> {
  if (!UUID.test(tenantId)) notFound();
  try {
    return await apiFetch<T>(`/operador/empresas/${tenantId}/bot${sufijo}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}
export const leerBotDeEmpresa = (tenantId: string) => leerDelBotDeEmpresa<BotDelPanel>(tenantId, "");
export const leerPagosDelBotDeEmpresa = (tenantId: string) => leerDelBotDeEmpresa<{ pagos: MedioDePagoDeLaTienda[]; entregas?: string[] }>(tenantId, "/pagos");
export const leerPlantillasDelBotDeEmpresa = (tenantId: string) => leerDelBotDeEmpresa<Partial<Record<RubroDelBot, PlantillaDelBot>>>(tenantId, "/plantillas");

/** Lecturas de la integración con el CRM de UNA empresa (espejo de `/panel/integracion-crm`, más métricas y la muestra del validador). */
async function leerIntegracionDeEmpresa<T>(tenantId: string, sufijo: string): Promise<T> {
  if (!UUID.test(tenantId)) notFound();
  try {
    return await apiFetch<T>(`/operador/empresas/${tenantId}/integracion-crm${sufijo}`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}
export const leerIntegracionCrmDeEmpresa = (tenantId: string) => leerIntegracionDeEmpresa<import("./integracion-crm").IntegracionCrm>(tenantId, "");
export const leerMetricasCrm = (tenantId: string) => leerIntegracionDeEmpresa<import("./integracion-crm").MetricasCrm>(tenantId, "/metricas");
export const leerMuestraValidador = (tenantId: string) => leerIntegracionDeEmpresa<import("./integracion-crm").MuestraValidador>(tenantId, "/validador/muestra?limite=50");

/** El ruteo de UNA empresa, solo lectura (`/operador/empresas/:id/ruteo`): 404 = empresa que no existe. */
export async function leerRuteoDeEmpresa(tenantId: string): Promise<RuteoDeEmpresa> {
  if (!UUID.test(tenantId)) notFound();
  try {
    return await apiFetch<RuteoDeEmpresa>(`/operador/empresas/${tenantId}/ruteo`);
  } catch (error) {
    sinCupo(error);
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
}
