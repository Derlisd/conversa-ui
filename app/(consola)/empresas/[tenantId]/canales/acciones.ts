"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { CAMPOS, PROVEEDORES_POR_TIPO, esProveedor, esTipo, type Proveedor } from "./campos";

/**
 * Las tres Server Actions de Canales: la pantalla más sensible de la consola, porque por acá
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

export type EstadoRenovar = { error?: string; hecho?: boolean };

export type EstadoVerifyToken = {
  error?: string;
  /** `null`: la API respondió, y ese canal no tiene verify token. */
  token?: string | null;
};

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
function leerCredenciales(formData: FormData, proveedor: Proveedor): Credenciales {
  const credenciales: Record<string, string> = {};
  for (const campo of CAMPOS[proveedor]) {
    const valor = texto(formData, `cred_${campo.clave}`).trim();
    if (!valor) return { error: `Completá «${campo.etiqueta}». Las credenciales se reemplazan enteras: no se conserva nada de lo anterior.` };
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
  const leidas = leerCredenciales(formData, proveedor);
  if ("error" in leidas) return { error: leidas.error };

  try {
    // 204 sin cuerpo: no hay nada que mostrar después, y el estado no repite lo que se mandó.
    await apiFetch(`/operador/empresas/${tenantId}/canales/${canalId}/credenciales`, {
      method: "PUT",
      body: JSON.stringify({ credenciales: leidas.credenciales }),
    });
  } catch (error) {
    return { error: mensajeDeRenovar(error) };
  }
  return { hecho: true };
}

function mensajeDeRenovar(error: unknown): string {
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
