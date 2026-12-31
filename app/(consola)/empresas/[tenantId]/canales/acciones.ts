"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { textoDe, type EstadoAccion } from "../../../accion";
import { MOTIVO_MAX, MOTIVO_MIN, motivoValido } from "../webhooks/motivo";
import type { PlantillaAviso } from "@/lib/operador";
import { CAMPOS, PROVEEDORES_POR_TIPO, esProveedor, esTipo, type Proveedor } from "./campos";
import { errorDeRenovacion, guiaDeRenovacion, type GuiaMeta, type RespuestaRenovar } from "@/lib/error-de-renovacion";
import { errorDePagina } from "@/lib/errores-de-pagina";

/**
 * Las Server Actions de Canales: la pantalla más sensible de la consola, porque por acá
 * pasan las credenciales de WhatsApp de cada empresa.
 *
 * Reglas del archivo (la regla de secretos es el trabajo, no un detalle):
 * - **Ninguna credencial vuelve al navegador, ni siquiera tras un error.** Los estados que
 *   devuelven estas acciones llevan mensajes propios y, en el alta, los campos NO secretos del
 *   formulario; jamás un valor de credencial (ni los campos "no secretos" de credenciales, como
 *   `base_url`: se piden de nuevo). El formulario se vacía solo al terminar la acción.
 * - **Nada de lo que se muestra sale del cuerpo ni del `message` de la API**: tabla de mensajes
 *   propia, elegida por el status.
 * - **Nada se loguea.** Los errores de `apiFetch` no llevan cuerpo en su `message`, y acá no se
 *   interpola ningún valor de credencial en ningún texto.
 * - **El verify token sólo sale por `leerVerifyToken`**, que sólo corre cuando alguien lo pide
 *   (cada lectura queda auditada en la API). El alta no lo recibe ni lo devuelve.
 * - La sesión se juzga por la cookie (R8), antes de llamar a la API.
 */

export type EstadoAlta = {
  error?: string;
  /** Lo NO secreto que se escribió, para no obligar a escribirlo de nuevo tras un error. */
  valores?: { tipo: string; proveedor: string; identificador: string; identificador_externo: string };
};

export type CampoAltaWhatsapp = "waba_id" | "phone_number_id" | "access_token";

export type EstadoAltaWhatsapp = {
  error?: string;
  /** El campo al que apunta el error, para marcarlo en el formulario. */
  campo?: CampoAltaWhatsapp;
  /** Los ids (NO secretos) que se escribieron. El token jamás vuelve. */
  valores?: { waba_id: string; phone_number_id: string };
  hecho?: { telefono: string; nombre_verificado: string | null; resultado: "CREADO" | "ACTUALIZADO" | "REACTIVADO"; avisos: string[] };
};

export type EstadoRenovar = { error?: string; hecho?: boolean; avisos?: string[]; guia?: GuiaMeta };

export type EstadoVerifyToken = {
  error?: string;
  /** `null`: la API respondió, y ese canal no tiene verify token. */
  token?: string | null;
};

export type EstadoPlantillasAviso = { error?: string; plantillas?: PlantillaAviso[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(formData: FormData, nombre: string): string {
  const valor = formData.get(nombre);
  return typeof valor === "string" ? valor : "";
}

async function exigirSesion(): Promise<void> {
  if (!(await leerSesion())) redirect("/entrar");
}

type Credenciales = { credenciales: Record<string, string> } | { error: string };

/** Todos los campos del proveedor, no vacíos. Un faltante se nombra por su etiqueta, nunca por su valor. */
function leerCredenciales(formData: FormData, proveedor: Proveedor, renovando = false): Credenciales {
  const credenciales: Record<string, string> = {};
  for (const campo of CAMPOS[proveedor]) {
    const valor = texto(formData, `cred_${campo.clave}`).trim();
    if (!valor && renovando && campo.conservable) continue;
    if (!valor) return { error: `Completá «${campo.etiqueta}».` };
    credenciales[campo.clave] = valor;
  }
  if (proveedor === "SMTP") {
    const puerto = Number(credenciales.smtp_port);
    if (!/^\d+$/.test(credenciales.smtp_port) || puerto < 1 || puerto > 65535) return { error: "El puerto tiene que ser un número entre 1 y 65535." };
  }
  return { credenciales };
}

export async function altaCanal(_previo: EstadoAlta, formData: FormData): Promise<EstadoAlta> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const valores = {
    tipo: texto(formData, "tipo"),
    proveedor: texto(formData, "proveedor"),
    identificador: texto(formData, "identificador").trim(),
    identificador_externo: texto(formData, "identificador_externo").trim(),
  };
  if (!UUID.test(tenantId)) return { valores, error: "Esa empresa no existe." };
  if (!esTipo(valores.tipo)) return { valores, error: "Elegí el tipo de canal." };
  if (!esProveedor(valores.proveedor)) return { valores, error: "Elegí el proveedor." };
  if (!PROVEEDORES_POR_TIPO[valores.tipo].includes(valores.proveedor)) {
    return { valores, error: `${valores.proveedor} no es un proveedor válido para un canal de tipo ${valores.tipo}.` };
  }
  if (!valores.identificador) return { valores, error: "Escribí el identificador del canal." };
  // Meta rutea los mensajes entrantes por el phone_number_id: sin él el canal nace mudo.
  if (valores.proveedor === "META_CLOUD" && !valores.identificador_externo) {
    return { valores, error: "Escribí el phone_number_id de Meta: sin él no llegan mensajes a este canal." };
  }
  const leidas = leerCredenciales(formData, valores.proveedor);
  if ("error" in leidas) return { valores, error: leidas.error };

  try {
    await apiFetch(`/operador/empresas/${tenantId}/canales`, {
      method: "POST",
      body: JSON.stringify({
        tipo: valores.tipo,
        proveedor: valores.proveedor,
        identificador: valores.identificador,
        ...(valores.identificador_externo ? { identificador_externo: valores.identificador_externo } : {}),
        credenciales: leidas.credenciales,
      }),
    });
  } catch (error) {
    return { valores, error: mensajeDeAlta(error) };
  }

  // INERTE hoy (ver `empresas/acciones.ts`): las pantallas son dinámicas y `apiFetch` no cachea.
  revalidatePath("/empresas");
  // La respuesta del alta no se usa para nada más: no lleva el verify token, y la pantalla no puede mostrarlo ahí.
  redirect(`/empresas/${tenantId}/canales?alta=1`);
}

function mensajeDeAlta(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 409) return "Ya existe un canal con ese identificador externo (puede ser de otra empresa).";
    if (error.status === 400) return "La API rechazó los datos: revisá que el proveedor corresponda al tipo y que no falte ningún dato.";
    if (error.status === 404) return "Esa empresa no existe.";
  }
  return "No pudimos dar de alta el canal ahora. Probá de nuevo en un momento.";
}

export async function renovarCredenciales(_previo: EstadoRenovar, formData: FormData): Promise<EstadoRenovar> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const canalId = texto(formData, "canal_id");
  const proveedor = texto(formData, "proveedor");
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: "Ese canal no existe." };
  if (!esProveedor(proveedor)) return { error: "No sabemos qué credenciales lleva este canal." };
  const leidas = leerCredenciales(formData, proveedor, true);
  if ("error" in leidas) return { error: leidas.error };

  try {
    const r = await apiFetch<RespuestaRenovar>(`/operador/empresas/${tenantId}/canales/${canalId}/credenciales`, {
      method: "PUT",
      body: JSON.stringify({ credenciales: leidas.credenciales }),
    });
    return { hecho: true, avisos: r?.avisos ?? [] };
  } catch (error) {
    const guia = guiaDeRenovacion(error, proveedor);
    return { error: mensajeDeRenovar(error, proveedor), ...(guia ? { guia } : {}) };
  }
}

function mensajeDeRenovar(error: unknown, proveedor: Proveedor): string {
  const deMeta = errorDeRenovacion(error, proveedor);
  if (deMeta) return deMeta;
  if (error instanceof ErrorApi) {
    if (error.status === 404) return "Ese canal ya no existe en esta empresa.";
    if (error.status === 400) return "La API rechazó las credenciales: revisá que no falte ningún campo.";
  }
  return "No pudimos guardar las credenciales ahora. Probá de nuevo en un momento.";
}

type RespuestaVerifyToken = { webhook_verify_token: string | null };

export async function leerVerifyToken(_previo: EstadoVerifyToken, formData: FormData): Promise<EstadoVerifyToken> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const canalId = texto(formData, "canal_id");
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: "Ese canal no existe." };

  try {
    const r = await apiFetch<RespuestaVerifyToken>(`/operador/empresas/${tenantId}/canales/${canalId}/verify-token`);
    return { token: r.webhook_verify_token ?? null };
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese canal ya no existe en esta empresa." };
    return { error: "No pudimos leer el verify token ahora. Probá de nuevo en un momento." };
  }
}

export async function crearPlantillasAviso(_previo: EstadoPlantillasAviso, formData: FormData): Promise<EstadoPlantillasAviso> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const canalId = texto(formData, "canal_id");
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: "Ese canal no existe." };

  try {
    const plantillas = await apiFetch<PlantillaAviso[]>(`/operador/empresas/${tenantId}/canales/${canalId}/plantillas-aviso`, { method: "POST" });
    return { plantillas };
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese canal ya no existe en esta empresa." };
    return { error: "No pudimos crear las plantillas ahora. Probá de nuevo en un momento." };
  }
}

type RespuestaAltaWhatsapp = {
  telefono: string;
  nombre_verificado: string | null;
  resultado: "CREADO" | "ACTUALIZADO" | "REACTIVADO";
  avisos: string[];
};

const SOLO_DIGITOS = /^\d{1,30}$/;
const TEXTO_REVISAR_DATOS = "Revisá los datos: los ids son sólo números y el token no puede estar vacío.";

/** Tabla propia por `codigo` de la API: nunca se muestra su `message`. */
const ERRORES_ALTA_WHATSAPP: Record<string, { campo?: CampoAltaWhatsapp; texto: (estado: string) => string }> = {
  NO_CONFIGURADO: { texto: () => "Falta configurar la app de Meta en el servidor (META_APP_ID, META_APP_SECRET y META_WEBHOOK_VERIFY_TOKEN)." },
  TOKEN_INVALIDO: { campo: "access_token", texto: () => "El token no es válido o venció. Generá uno nuevo en el negocio del cliente." },
  TOKEN_OTRA_APP: { campo: "access_token", texto: () => "Ese token es de otra app de Meta. Generalo para nuestra app." },
  TOKEN_SIN_PERMISOS: {
    campo: "access_token",
    texto: () =>
      "El token no tiene permiso sobre esa cuenta de WhatsApp. Revisá que el usuario de sistema tenga la cuenta asignada y los permisos whatsapp_business_management y whatsapp_business_messaging.",
  },
  NUMERO_NO_ENCONTRADO: { campo: "phone_number_id", texto: () => "Meta no encuentra ese número con este token. Revisá el id del número." },
  NUMERO_DE_OTRA_WABA: { campo: "phone_number_id", texto: () => "Ese número no pertenece a esa cuenta de WhatsApp." },
  NUMERO_SIN_REGISTRAR: {
    campo: "phone_number_id",
    texto: () => "El número todavía no está activado en la API de WhatsApp. La empresa lo puede activar sola desde su panel: Canales → Conectar WhatsApp.",
  },
  NUMERO_NO_DISPONIBLE: { campo: "phone_number_id", texto: (estado) => `Meta muestra el número como ${estado}; no se puede conectar así.` },
  SUSCRIPCION_FALLIDA: { texto: () => "No se pudo suscribir nuestra app a la cuenta de WhatsApp. Probá de nuevo; si sigue, revisá los permisos del token." },
  META_NO_RESPONDE: { texto: () => "Meta no respondió. Probá de nuevo en un momento." },
  NUMERO_DE_OTRA_EMPRESA: { campo: "phone_number_id", texto: () => "Ese número ya está conectado a otra empresa." },
  NUMERO_EN_EMPRESA_DE_BAJA: { campo: "phone_number_id", texto: () => "Ese número figura en una empresa dada de baja; hay que liberarlo primero." },
};

function errorDeAltaWhatsapp(error: unknown): { error: string; campo?: CampoAltaWhatsapp } {
  if (error instanceof ErrorApi) {
    const cuerpo = (error.cuerpo ?? {}) as { codigo?: unknown; estado?: unknown };
    const entrada = typeof cuerpo.codigo === "string" && Object.hasOwn(ERRORES_ALTA_WHATSAPP, cuerpo.codigo) ? ERRORES_ALTA_WHATSAPP[cuerpo.codigo] : undefined;
    if (entrada) {
      // El estado viene de Meta vía la API: sólo se muestra si parece un estado (MAYÚSCULAS y guiones bajos).
      const estado = typeof cuerpo.estado === "string" && /^[A-Z_]{1,30}$/.test(cuerpo.estado) ? cuerpo.estado : "desconocido";
      return { error: entrada.texto(estado), ...(entrada.campo ? { campo: entrada.campo } : {}) };
    }
    if (error.status === 400) return { error: TEXTO_REVISAR_DATOS };
  }
  return { error: "No pudimos dar de alta el número ahora. Probá de nuevo en un momento." };
}

export async function altaWhatsapp(_previo: EstadoAltaWhatsapp, formData: FormData): Promise<EstadoAltaWhatsapp> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const valores = { waba_id: texto(formData, "waba_id").trim(), phone_number_id: texto(formData, "phone_number_id").trim() };
  // El token se recorta y se manda; no entra en `valores` ni en ningún estado devuelto.
  const accessToken = texto(formData, "access_token").trim();
  if (!UUID.test(tenantId)) return { valores, error: "Esa empresa no existe." };
  if (!SOLO_DIGITOS.test(valores.waba_id)) return { valores, campo: "waba_id", error: TEXTO_REVISAR_DATOS };
  if (!SOLO_DIGITOS.test(valores.phone_number_id)) return { valores, campo: "phone_number_id", error: TEXTO_REVISAR_DATOS };
  if (!accessToken || accessToken.length > 4096) return { valores, campo: "access_token", error: TEXTO_REVISAR_DATOS };

  try {
    const r = await apiFetch<RespuestaAltaWhatsapp>(`/operador/empresas/${tenantId}/canales/whatsapp`, {
      method: "POST",
      body: JSON.stringify({ waba_id: valores.waba_id, phone_number_id: valores.phone_number_id, access_token: accessToken }),
    });
    // Se copian campo por campo: lo que la API agregue por su cuenta no pasa al navegador.
    return {
      hecho: {
        telefono: r.telefono,
        nombre_verificado: r.nombre_verificado ?? null,
        resultado: r.resultado,
        avisos: Array.isArray(r.avisos) ? r.avisos.filter((a): a is string => typeof a === "string") : [],
      },
    };
  } catch (error) {
    return { valores, ...errorDeAltaWhatsapp(error) };
  }
}

/** Baja lógica de un canal, con motivo (3 a 200 caracteres). Los ids vienen atados con `bind`. */
export async function bajaCanal(tenantId: string, canalId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: SIN_CANAL };
  const motivo = motivoValido(textoDe(formData, "motivo"));
  if (motivo === null) return { error: `Escribí el motivo (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres): queda registrado con tu nombre y la fecha.` };
  return cambiarCanal(tenantId, canalId, "baja", { motivo }, "No pudimos dar de baja el canal ahora. Recargá la pantalla para ver cómo quedó y probá de nuevo.");
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- firma fija (previo, datos) de `useActionState`
export async function reactivarCanal(tenantId: string, canalId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: SIN_CANAL };
  return cambiarCanal(tenantId, canalId, "reactivar", undefined, "No pudimos reactivar el canal ahora. Recargá la pantalla para ver cómo quedó y probá de nuevo.");
}

const SIN_CANAL = "Ese canal ya no existe en esta empresa. Recargá la pantalla.";

async function cambiarCanal(tenantId: string, canalId: string, accion: "baja" | "reactivar", cuerpo: object | undefined, falla: string): Promise<EstadoAccion> {
  let r: { avisos?: unknown } | undefined;
  try {
    r = await apiFetch<{ avisos?: unknown } | undefined>(`/operador/empresas/${tenantId}/canales/${canalId}/${accion}`, { method: "POST", ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) });
  } catch (error) {
    return { error: mensajeDeApi(error, falla, { 404: SIN_CANAL }) };
  }
  const avisos = r?.avisos;
  revalidatePath(`/empresas/${tenantId}/canales`);
  revalidatePath("/hoy");
  // El diálogo se desmonta con la tarjeta: el aviso viaja a la lista, con un texto propio.
  if (Array.isArray(avisos) && avisos.length > 0) redirect(`/empresas/${tenantId}/canales?aviso=sin-suscripcion`);
  return { ok: true };
}

type Instagram = { id: string; usuario: string | null };

/** Lo que la API encontró en la página, antes de conectar. */
export type PaginaEncontrada = {
  pagina: { id: string; nombre: string };
  instagram: Instagram | null;
  permisos_faltan_instagram: string[];
  /** El canal activo de una cuenta de Instagram que la página ya no tiene. */
  instagram_anterior: { identificador: string } | null;
  conectados: { messenger: boolean; instagram: boolean };
  avisos: string[];
};

type CanalConectado = { proveedor: string; identificador: string; resultado: "CREADO" | "ACTUALIZADO" | "REACTIVADO" };

export type EstadoPagina = {
  error?: string;
  encontrado?: PaginaEncontrada;
  hecho?: { canales: CanalConectado[]; avisos: string[] };
};

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((a): a is string => typeof a === "string") : []);
const CANALES_DE_PAGINA = ["MESSENGER", "INSTAGRAM"];

/**
 * Conectar una página de Facebook en dos pasos (`paso`): primero se comprueba y se muestra lo encontrado, después se
 * conectan los canales elegidos. El token lo manda el navegador en los dos y no vuelve en ningún estado.
 */
export async function paginaDeRedes(previo: EstadoPagina, formData: FormData): Promise<EstadoPagina> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const paginaId = texto(formData, "pagina_id").trim();
  const accessToken = texto(formData, "access_token").trim();
  const conectar = texto(formData, "paso") === "conectar";
  const antes = conectar && previo.encontrado ? { encontrado: previo.encontrado } : {};
  if (!UUID.test(tenantId)) return { error: "Esa empresa no existe." };
  if (!SOLO_DIGITOS.test(paginaId)) return { ...antes, error: "El id de la página son solo números." };
  if (!accessToken || accessToken.length > 4096) return { ...antes, error: "Pegá el token completo." };
  const canales = formData.getAll("canales").filter((c): c is string => typeof c === "string" && CANALES_DE_PAGINA.includes(c));
  if (conectar && canales.length === 0) return { ...antes, error: "Elegí Messenger, Instagram o los dos." };

  const pedir = <T,>(paso: string, cuerpo: object) =>
    apiFetch<T>(`/operador/empresas/${tenantId}/canales/meta/${paso}`, { method: "POST", body: JSON.stringify(cuerpo) });
  try {
    // En las dos respuestas se copia campo por campo: lo que la API agregue por su cuenta no pasa al navegador.
    if (!conectar) {
      const r = await pedir<PaginaEncontrada>("comprobar", { pagina_id: paginaId, access_token: accessToken });
      return {
        encontrado: {
          pagina: { id: r.pagina.id, nombre: r.pagina.nombre },
          instagram: r.instagram ? { id: r.instagram.id, usuario: r.instagram.usuario } : null,
          permisos_faltan_instagram: textos(r.permisos_faltan_instagram),
          instagram_anterior: r.instagram_anterior ? { identificador: r.instagram_anterior.identificador } : null,
          conectados: { messenger: r.conectados.messenger === true, instagram: r.conectados.instagram === true },
          avisos: textos(r.avisos),
        },
      };
    }
    const r = await pedir<{ canales: CanalConectado[]; avisos: string[] }>("conectar", { pagina_id: paginaId, access_token: accessToken, canales });
    revalidatePath(`/empresas/${tenantId}/canales`);
    revalidatePath("/hoy");
    return {
      hecho: {
        canales: r.canales.map((c) => ({ proveedor: c.proveedor, identificador: c.identificador, resultado: c.resultado })),
        avisos: textos(r.avisos),
      },
    };
  } catch (error) {
    const dePagina = errorDePagina(error);
    if (dePagina) return { ...antes, error: dePagina };
    if (error instanceof ErrorApi && error.status === 404) return { ...antes, error: "Esa empresa no existe." };
    return { ...antes, error: conectar ? "No pudimos conectar la página ahora. Probá de nuevo en un momento." : "No pudimos comprobar la página ahora. Probá de nuevo en un momento." };
  }
}
