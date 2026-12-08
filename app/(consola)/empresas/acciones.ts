"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { RUTA_DEL_PANEL } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";

/**
 * Las dos Server Actions de Empresas: la primera pantalla de la consola que
 * ESCRIBE. El navegador no habla con la API (D-C, R7): habla con estas
 * funciones y éstas con `apiFetch`.
 *
 * Reglas del archivo:
 * - **Lo que se muestra sale de una tabla de mensajes propia**, elegida por el
 *   status; nunca el cuerpo ni el `message` de la API (el cuerpo viaja en
 *   `ErrorApi.cuerpo` para que usarlo sea una decisión, y acá no se usa).
 * - **La sesión se juzga por la cookie** (R8): sin sesión se va a `/entrar`
 *   antes de llamar. Un token vencido da 404 y se leería como "la empresa no
 *   existe".
 * - **`password_generada` es un secreto de una sola vez.** Va de la respuesta de
 *   la API al estado que vuelve al formulario y a ningún otro lado: ni log, ni
 *   mensaje de error, ni URL, ni `revalidatePath`. Quien llama a esta acción es
 *   el único que la recibe.
 */

export type EstadoEmpresa = {
  error?: string;
  /** Lo escrito, para no obligar a escribirlo de nuevo tras un error. */
  valores?: { nombre: string; slug: string; ruc: string };
};

export type ResultadoPersona = {
  email: string;
  /** El rol que la API dice que QUEDÓ (no el que se pidió). */
  rol: string;
  rolPedido: string;
  creada: boolean;
  /** La persona estaba bloqueada (dada de baja global) y volvió a entrar. */
  reactivada?: boolean;
  /** Sólo si el servidor la generó para una persona nueva. Se muestra una vez. */
  passwordGenerada?: string;
};

export type EstadoPersona = {
  error?: string;
  email?: string;
  resultado?: ResultadoPersona;
};

type RespuestaEmpresa = { id: string };
type RespuestaPersona = { email: string; rol: string; creada: boolean; reactivada?: boolean; password_generada?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = ["ADMIN", "AGENTE"];
const SLUG = /^[a-z0-9-]+$/;

function texto(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor : "";
}

/** Sin sesión utilizable no se llama a la API: se vuelve a entrar. */
async function exigirSesion(): Promise<void> {
  if (!(await leerSesion())) redirect("/entrar");
}

export async function crearEmpresa(_previo: EstadoEmpresa, formData: FormData): Promise<EstadoEmpresa> {
  await exigirSesion();
  const valores = { nombre: texto(formData, "nombre").trim(), slug: texto(formData, "slug").trim(), ruc: texto(formData, "ruc").trim() };
  if (!valores.nombre) return { valores, error: "Escribí el nombre de la empresa." };
  if (!valores.slug) return { valores, error: "Escribí el slug de la empresa." };
  if (!SLUG.test(valores.slug)) return { valores, error: "El slug sólo admite minúsculas, números y guiones." };

  let creada: RespuestaEmpresa;
  try {
    creada = await apiFetch<RespuestaEmpresa>("/operador/empresas", {
      method: "POST",
      body: JSON.stringify({ nombre: valores.nombre, slug: valores.slug, ...(valores.ruc ? { ruc: valores.ruc } : {}) }),
    });
  } catch (error) {
    // Con sesión viva, un 404 de la colección de operador es "esta persona no tiene acceso" (Ruling P2-G).
    if (error instanceof ErrorApi && error.status === 404) redirect(RUTA_DEL_PANEL);
    return { valores, error: mensajeDeEmpresa(error) };
  }

  // INERTE hoy: las pantallas son dinámicas y `apiFetch` usa `cache: "no-store"`, así que no hay nada cacheado
  // que invalidar; sacar estas dos líneas no cambia ningún comportamiento observable (verificado mutando: la suite
  // sigue verde). Se quedan porque el brief de la Task 9 las pide y para el día que algo de Hoy o de Empresas se
  // cachee. Ningún test las cubre ni puede cubrirlas.
  revalidatePath("/hoy");
  revalidatePath("/empresas");
  redirect(`/empresas/${creada.id}/personas?nueva=1`);
}

function mensajeDeEmpresa(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 409) return "Ya existe una empresa con ese slug. Elegí otro.";
    if (error.status === 400) return "La API rechazó los datos: revisá el nombre, el slug (minúsculas, números y guiones) y el RUC (hasta 32 caracteres).";
  }
  return "No pudimos dar de alta la empresa ahora. Probá de nuevo en un momento.";
}

export async function altaPersona(_previo: EstadoPersona, formData: FormData): Promise<EstadoPersona> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const email = texto(formData, "email").trim();
  const rol = texto(formData, "rol");
  if (!UUID.test(tenantId)) return { email, error: "Esa empresa no existe." };
  if (!email) return { email, error: "Escribí el email de la persona." };
  if (!ROLES.includes(rol)) return { email, error: "Elegí un rol." };

  let respuesta: RespuestaPersona;
  try {
    // Sin `password`: la contraseña la genera el servidor y vuelve una sola vez.
    respuesta = await apiFetch<RespuestaPersona>(`/operador/empresas/${tenantId}/personas`, {
      method: "POST",
      body: JSON.stringify({ email, rol }),
    });
  } catch (error) {
    return { email, error: mensajeDePersona(error) };
  }

  // INERTE hoy: las pantallas son dinámicas y `apiFetch` usa `cache: "no-store"`, así que no hay nada cacheado
  // que invalidar; sacar estas dos líneas no cambia ningún comportamiento observable (verificado mutando: la suite
  // sigue verde). Se quedan porque el brief de la Task 9 las pide y para el día que algo de Hoy o de Empresas se
  // cachee. Ningún test las cubre ni puede cubrirlas.
  revalidatePath("/hoy");
  revalidatePath("/empresas");
  return {
    resultado: {
      email: respuesta.email,
      rol: respuesta.rol,
      rolPedido: rol,
      creada: respuesta.creada,
      ...(respuesta.reactivada ? { reactivada: true } : {}),
      ...(respuesta.password_generada ? { passwordGenerada: respuesta.password_generada } : {}),
    },
  };
}

function mensajeDePersona(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 400) return "La API rechazó los datos: revisá que el email sea válido.";
    // Con sesión viva, el 404 de un recurso concreto es "esa empresa no existe" (Ruling P2-G).
    if (error.status === 404) return "Esa empresa no existe.";
  }
  return "No pudimos dar de alta a la persona ahora. Probá de nuevo en un momento.";
}
