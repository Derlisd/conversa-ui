"use server";
import { borradoPendienteEnNovasis } from "./borrado-pendiente";
/* eslint-disable @typescript-eslint/no-unused-vars -- la acción lleva la firma fija (previo, datos) de `useActionState` */

import { ErrorApi, apiFetch } from "@/lib/api";
import { textoDeFalta } from "@/lib/borrado";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { UUID, exigirSesion, textoDe, type EstadoAccion } from "../../../accion";

/** Borrar todos los datos de un contacto (`POST /operador/empresas/:id/contactos/:id/suprimir`). Ambos ids viajan atados. */
export async function suprimirContacto(tenantId: string, contactoId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(contactoId)) return { error: "Ese contacto no existe." };
  if (textoDe(formData, "confirmacion") !== "BORRAR") return { error: "Para confirmar, escribí BORRAR en mayúsculas." };
  let respuesta: unknown;
  try {
    respuesta = await apiFetch<unknown>(`/operador/empresas/${tenantId}/contactos/${contactoId}/suprimir`, { method: "POST" });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 404) return { error: "Ese contacto no existe en esta empresa." };
    return { error: mensajeDeApi(error, "No pudimos suprimir los datos ahora. Probá de nuevo en un momento.") };
  }
  const r = (typeof respuesta === "object" && respuesta !== null ? respuesta : {}) as { archivos_pendientes?: unknown; chatwoot_pendiente?: unknown; chatwoot_apagado?: unknown };
  // Quien lee esto es el operador: si está apagado, la prende él.
  if (r.chatwoot_pendiente === true && r.chatwoot_apagado === true) {
    return { ok: true, aviso: "Los datos se borraron en Conecta. Todavía falta borrar la copia en Chatwoot. La conexión con Chatwoot está apagada: hay que prenderla para que termine." };
  }
  const falta = textoDeFalta({
    falta: [...(r.archivos_pendientes === true ? (["archivos"] as const) : []), ...(r.chatwoot_pendiente === true ? (["chatwoot"] as const) : []), ...(borradoPendienteEnNovasis(respuesta) ? (["novasis"] as const) : [])],
  });
  return { ok: true, aviso: falta ? `Los datos se borraron en Conecta. Todavía ${falta.replace("Falta", "falta")}` : "Los datos de la persona se borraron. No quedó nada pendiente." };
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
