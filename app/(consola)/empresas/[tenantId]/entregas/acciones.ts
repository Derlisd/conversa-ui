"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerSesion } from "@/lib/sesion";
import { FILTROS, consultaExtra, filtroValido, leerFiltrosExtra } from "./filtro";
import { prepararLote } from "./lote";

/**
 * Las dos Server Actions de Entregas: reintentar una y reintentar en lote.
 *
 * - Los mensajes son propios, elegidos por el status: nada de lo que se muestra sale del cuerpo ni del
 *   `message` de la API.
 * - **Éxito = redirect** a la misma pantalla con lo que pasó en la URL (`?r=una` o `?r=lote.R.N.O`). Una
 *   acción que sale bien hace desaparecer la fila de la lista filtrada, y con ella el componente que
 *   tenía el aviso: lo que queda en la URL sobrevive. Sólo son tres números que el servidor ya devolvió.
 * - La sesión se juzga por la cookie (R8), antes de llamar a la API.
 * - El lote manda como mucho `TOPE_LOTE` ids (los primeros) y el aviso dice cuántos quedaron sin mandar.
 */

export type EstadoReintento = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(formData: FormData, nombre: string): string {
  const valor = formData.get(nombre);
  return typeof valor === "string" ? valor : "";
}

async function exigirSesion(): Promise<void> {
  if (!(await leerSesion())) redirect("/entrar");
}

type Resultado = { reintentadas: number; no_aplicables: number };

function volver(tenantId: string, formData: FormData, resultado: string): never {
  const f = filtroValido(texto(formData, "estado")) ?? FILTROS[0];
  const extra = consultaExtra(leerFiltrosExtra({ webhook_id: texto(formData, "webhook_id") || undefined, desde: texto(formData, "desde") || undefined, hasta: texto(formData, "hasta") || undefined }));
  // INERTE hoy (ver `empresas/acciones.ts`): las pantallas son dinámicas y `apiFetch` no cachea.
  revalidatePath(`/empresas/${tenantId}/entregas`);
  redirect(`/empresas/${tenantId}/entregas?estado=${f}${extra}&r=${resultado}`);
}

export async function reintentarUna(_previo: EstadoReintento, formData: FormData): Promise<EstadoReintento> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  const entregaId = texto(formData, "entrega_id");
  if (!UUID.test(tenantId) || !UUID.test(entregaId)) return { error: "Esa entrega no existe." };

  try {
    await apiFetch(`/operador/empresas/${tenantId}/entregas/${entregaId}/reintentar`, { method: "POST" });
  } catch (error) {
    return { error: mensajeDeUna(error) };
  }
  return volver(tenantId, formData, "una");
}

function mensajeDeUna(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 404) return "Esa entrega ya no existe en esta empresa.";
    if (error.status === 409) return "Esa entrega ya no está rendida: alguien la movió. Recargá la lista.";
    if (error.status === 503) return "La cola de entregas no responde ahora. Probá de nuevo en un momento.";
  }
  return "No pudimos reintentar la entrega ahora. Probá de nuevo en un momento.";
}

export async function reintentarLote(_previo: EstadoReintento, formData: FormData): Promise<EstadoReintento> {
  await exigirSesion();
  const tenantId = texto(formData, "tenant_id");
  if (!UUID.test(tenantId)) return { error: "Esa empresa no existe." };
  const { enviar, omitidas } = prepararLote(formData.getAll("entrega_ids").filter((v): v is string => typeof v === "string"));
  if (enviar.length === 0) return { error: "No hay ninguna entrega para reintentar." };

  let resultado: Resultado;
  try {
    resultado = await apiFetch<Resultado>(`/operador/empresas/${tenantId}/entregas/reintentar`, {
      method: "POST",
      body: JSON.stringify({ entrega_ids: enviar }),
    });
  } catch (error) {
    return { error: mensajeDeLote(error) };
  }
  const entero = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);
  return volver(tenantId, formData, `lote.${entero(resultado.reintentadas)}.${entero(resultado.no_aplicables)}.${omitidas}`);
}

function mensajeDeLote(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.status === 404) return "Alguna de esas entregas ya no existe en esta empresa: no se reintentó ninguna. Recargá la lista.";
    if (error.status === 400) return "La API rechazó el pedido: no se reintentó ninguna.";
    if (error.status === 503) return "La cola de entregas no responde ahora. Puede que algunas ya se hayan encolado: recargá la lista.";
  }
  return "No pudimos reintentar las entregas ahora. Probá de nuevo en un momento.";
}
