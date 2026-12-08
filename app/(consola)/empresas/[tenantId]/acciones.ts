"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- las acciones llevan la firma fija (previo, datos) de `useActionState`, aunque algunas no lean ninguno */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion, textoDe, type EstadoAccion } from "../../accion";
import { MOTIVO_MAX, MOTIVO_MIN, motivoValido } from "./webhooks/motivo";

/**
 * Las acciones de la ficha de una empresa: editarla, suspenderla (con motivo) y reactivarla.
 *
 * - La sesión se juzga por la cookie (R8) antes de llamar a la API; los ids vienen atados con `bind`, no de campos.
 * - Para 400/403/409 se muestra el mensaje que la API redacta (`mensajeDeApi`); el resto, un texto propio.
 * - Éxito: suspender y reactivar devuelven `{ ok }` y refrescan la ficha; editar vuelve a la ficha con `?r=editada`.
 */

export type EstadoEditarEmpresa = { error?: string; valores?: { nombre: string; ruc: string } };

const SIN_EMPRESA = "Esa empresa ya no existe. Volvé a la lista de empresas.";

export async function editarEmpresa(tenantId: string, _previo: EstadoEditarEmpresa, formData: FormData): Promise<EstadoEditarEmpresa> {
  await exigirSesion();
  const valores = { nombre: textoDe(formData, "nombre").trim(), ruc: textoDe(formData, "ruc").trim() };
  if (!UUID.test(tenantId)) return { valores, error: SIN_EMPRESA };
  if (!valores.nombre) return { valores, error: "Escribí el nombre de la empresa." };
  if (valores.ruc.length > 32) return { valores, error: "El RUC admite hasta 32 caracteres." };
  try {
    await apiFetch(`/operador/empresas/${tenantId}`, {
      method: "PATCH",
      body: JSON.stringify({ nombre: valores.nombre, ...(valores.ruc ? { ruc: valores.ruc } : {}) }),
    });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { valores, error: SIN_EMPRESA };
    return { valores, error: mensajeDeApi(error, "No pudimos guardar los cambios ahora. Probá de nuevo en un momento.") };
  }
  revalidatePath("/empresas");
  revalidatePath(`/empresas/${tenantId}`);
  redirect(`/empresas/${tenantId}?r=editada`);
}

async function cambiarEstado(tenantId: string, accion: "suspender" | "reactivar", cuerpo?: object): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: SIN_EMPRESA };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/${accion}`, { method: "POST", ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: SIN_EMPRESA };
    const verbo = accion === "suspender" ? "suspender" : "reactivar";
    return { error: mensajeDeApi(error, `No pudimos ${verbo} la empresa ahora. Recargá la pantalla para ver cómo quedó y probá de nuevo.`) };
  }
  revalidatePath("/hoy");
  revalidatePath("/empresas");
  revalidatePath(`/empresas/${tenantId}`);
  return { ok: true };
}

export async function suspenderEmpresa(tenantId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  const motivo = motivoValido(textoDe(formData, "motivo"));
  if (motivo === null) return { error: `Escribí el motivo (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres): queda registrado con tu nombre y la fecha.` };
  return cambiarEstado(tenantId, "suspender", { motivo });
}

export async function reactivarEmpresa(tenantId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  return cambiarEstado(tenantId, "reactivar");
}

