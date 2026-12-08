"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- la acción lleva la firma fija (previo, datos) de `useActionState` */

import { ErrorApi, apiFetch } from "@/lib/api";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion, type EstadoAccion } from "../../../accion";

/** Suprimir los resúmenes y transcripciones de un contacto (`POST /operador/empresas/:id/contactos/:id/suprimir`). Ambos ids viajan atados. */
export async function suprimirContacto(tenantId: string, contactoId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(contactoId)) return { error: "Ese contacto no existe." };
  let respuesta: unknown;
  try {
    respuesta = await apiFetch<unknown>(`/operador/empresas/${tenantId}/contactos/${contactoId}/suprimir`, { method: "POST" });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese contacto no existe en esta empresa." };
    return { error: mensajeDeApi(error, "No pudimos suprimir los datos ahora. Probá de nuevo en un momento.") };
  }
  if (borradoPendienteEnNovasis(respuesta)) return { ok: true, aviso: "Los datos se suprimieron en Conecta. El borrado en Novasis quedó pendiente y se reintenta solo." };
  return { ok: true, aviso: "Los datos del contacto se suprimieron." };
}

/** La API avisa si el borrado en Novasis quedó pendiente (el campo puede llamarse de varias formas mientras se cierra el contrato). */
export function borradoPendienteEnNovasis(r: unknown): boolean {
  if (typeof r !== "object" || r === null) return false;
  const o = r as Record<string, unknown>;
  return o.novasis_pendiente === true || o.pendiente_en_novasis === true || o.pendiente_novasis === true || o.novasis === "pendiente" || o.novasis === "PENDIENTE" || o.estado_novasis === "PENDIENTE";
}

export type ContactoBuscado = { id: string; nombre: string | null; telefono_mascara: string; canal: string | null; ultimo_mensaje_en: string | null };
export type PaginaContactos = { items: ContactoBuscado[]; total: number; pagina: number; tamanio: number };

const TAMANIO = 10;

/** Busca contactos de la empresa (`GET /operador/empresas/:id/contactos?q=&pagina=&tamanio=`): el teléfono sale enmascarado desde la API. */
export async function buscarContactos(tenantId: string, q: string, pagina: number): Promise<{ datos: PaginaContactos } | { error: string }> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  const p = Number.isInteger(pagina) && pagina >= 1 ? pagina : 1;
  const query = new URLSearchParams({ pagina: String(p), tamanio: String(TAMANIO) });
  const t = q.trim().slice(0, 100);
  if (t) query.set("q", t);
  try {
    const r = await apiFetch<Partial<PaginaContactos>>(`/operador/empresas/${tenantId}/contactos?${query}`);
    return { datos: { items: Array.isArray(r.items) ? r.items : [], total: r.total ?? 0, pagina: r.pagina ?? p, tamanio: r.tamanio ?? TAMANIO } };
  } catch (error) {
    return { error: mensajeDeApi(error, "No pudimos buscar contactos ahora. Probá de nuevo en un momento.", { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
}
