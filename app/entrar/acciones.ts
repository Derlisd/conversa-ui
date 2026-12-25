"use server";

import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { borrarSesion, guardarSesion } from "@/lib/sesion";
import { RUTA_DE_LA_BANDEJA, RUTA_DEL_PANEL } from "@/lib/panel";
import { AVISOS, type CodigoAviso } from "./avisos";

/**
 * Las dos Server Actions de la pantalla de entrar.
 *
 * El navegador nunca habla con la API (D-C, R7): habla con estas funciones, y
 * éstas con `apiFetch`. Dos reglas que valen para todo el archivo:
 *
 * - **Nada del cuerpo de la API llega a la pantalla.** Lo que se muestra sale
 *   de una tabla de mensajes propia, elegida por el status. Un `ErrorApi`
 *   lleva el cuerpo en `cuerpo` justamente para que usarlo sea una decisión
 *   explícita; acá la decisión es no usarlo.
 * - **Nada que contenga una credencial se devuelve ni se loguea.** El
 *   `access_token` va de la respuesta a `guardarSesion` sin pasar por una
 *   variable que se serialice. Lo único que sube al navegador es el
 *   `token_seleccion`, que dura 5 minutos y sólo sirve para elegir empresa
 *   (no abre ninguna ruta de la consola).
 */

/** `estado`: una empresa SUSPENDIDA se ofrece igual (deuda 33) y el selector lo dice antes de elegirla. */
export type Empresa = { tenant_id: string; nombre: string; slug: string; rol: string; estado: "ACTIVO" | "SUSPENDIDO" };

/** Lo que el primer paso le devuelve a su formulario. */
export type EstadoEntrar = {
  error?: string;
  /** El email se conserva para no obligar a escribirlo de nuevo tras un error. */
  email?: string;
  /** Si hay más de una empresa, el segundo paso se dibuja con esto. */
  seleccion?: { tokenSeleccion: string; empresas: Empresa[] };
};

type RespuestaLogin = { token_seleccion: string; empresas: Empresa[] };
type RespuestaEmpresa = { access_token: string; usuario: { es_operador: boolean } };

/** Adónde se vuelve después de entrar: sólo `/copiloto` (el popup de la Dashboard App de Chatwoot). Nunca una URL que venga del navegador. */
function destinoDeVuelta(formData: FormData): string | null {
  return texto(formData, "volver") === "/copiloto" ? "/copiloto" : null;
}

function texto(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor : "";
}

/** Primer paso: email y contraseña. */
export async function entrar(_previo: EstadoEntrar, formData: FormData): Promise<EstadoEntrar> {
  const email = texto(formData, "email").trim();
  const password = texto(formData, "password");
  if (!email || !password) {
    return { email, error: "Escribí tu email y tu contraseña." };
  }

  let respuesta: RespuestaLogin;
  try {
    respuesta = await apiFetch<RespuestaLogin>("/auth/login", {
      method: "POST",
      sinCredencial: true,
      body: JSON.stringify({ email, password }),
    });
  } catch (error) {
    return { email, error: mensajeDeLogin(error) };
  }

  if (respuesta.empresas.length === 0) {
    return { email, error: "Tu cuenta no está en ninguna empresa activa." };
  }

  // §11.2: con una sola membresía la persona entra directo. El backend
  // siempre hace dos pasos (decisión del Proyecto 1); encadenarlos es de acá.
  // Se ofrecen TODAS, también donde es AGENTE: ahí trabaja en la bandeja.
  const { empresas } = respuesta;
  if (empresas.length === 1) {
    return finalizar(respuesta.token_seleccion, empresas[0].tenant_id, empresas[0].rol, email, destinoDeVuelta(formData));
  }

  return { email, seleccion: { tokenSeleccion: respuesta.token_seleccion, empresas } };
}

function mensajeDeLogin(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 401) return "El email o la contraseña no son correctos.";
    if (error.status === 429) return "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";
  }
  // Sin detalle: ni el cuerpo de la API ni el mensaje del error (que puede ser
  // de red) son para una pantalla.
  return "No pudimos entrar ahora. Probá de nuevo en un momento.";
}

/**
 * Segundo paso: la empresa elegida. Es un `<form action>` común, así que no
 * devuelve estado: o redirige a la consola, o vuelve al primer paso con un
 * aviso.
 */
export async function elegirEmpresa(formData: FormData): Promise<void> {
  const tenantId = texto(formData, "tenant_id");
  const resultado = await finalizar(texto(formData, "token_seleccion"), tenantId, texto(formData, `rol_${tenantId}`), "", destinoDeVuelta(formData));
  // `finalizar` sólo vuelve si algo falló; si salió bien ya redirigió.
  redirect(`/entrar?aviso=${resultado.aviso}`);
}

/**
 * Pide la sesión para `tenantId`, la guarda y redirige. Si falla devuelve el
 * código de aviso (o, para el primer paso, el estado con el mensaje).
 * `redirect` lanza, así que va fuera de cualquier `try`.
 *
 * `rol` solo elige la pantalla de llegada (puede venir del formulario): quién puede ver qué lo decide la API en cada pedido.
 */
async function finalizar(tokenSeleccion: string, tenantId: string, rol: string, email: string, volver: string | null = null): Promise<EstadoEntrar & { aviso: CodigoAviso }> {
  let respuesta: RespuestaEmpresa;
  try {
    respuesta = await apiFetch<RespuestaEmpresa>("/auth/empresa", {
      method: "POST",
      sinCredencial: true,
      headers: { Authorization: `Bearer ${tokenSeleccion}` },
      body: JSON.stringify({ tenant_id: tenantId }),
    });
    await guardarSesion(respuesta.access_token);
  } catch (error) {
    const aviso: CodigoAviso =
      error instanceof ErrorApi && error.status === 401
        ? "vencido"
        : error instanceof ErrorApi && error.status === 404
          ? "empresa-no-disponible"
          : "error";
    return { email, aviso, error: AVISOS[aviso] };
  }

  // El login ya bifurca con el dato de la respuesta (el JWT no lleva `es_operador`, ruling P2-G): el operador va
  // a la consola; el `AGENTE`, a la bandeja; el resto, al panel de su empresa (si no tiene el rol, el panel le
  // responde 403 y `leerMiEmpresa` lo manda a `/sin-acceso`).
  if (volver) redirect(volver);
  redirect(respuesta.usuario.es_operador ? "/hoy" : rol === "AGENTE" ? RUTA_DE_LA_BANDEJA : RUTA_DEL_PANEL);
}

/** Salir: tira la cookie de este navegador (el JWT no tiene revocación, ver `borrarSesion`). */
export async function salir(): Promise<void> {
  await borrarSesion();
  redirect("/entrar");
}
