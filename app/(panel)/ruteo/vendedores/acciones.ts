"use server";

import { revalidatePath } from "next/cache";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { llamar } from "../llamar";

/** Vínculos vendedor ↔ persona (ADMIN). El código de migración lo genera la API la primera vez y no cambia. */

const REF_VALIDA = (ref: string) => ref.length >= 1 && ref.length <= 120;
const POLITICAS = ["ESPERAR", "RESPALDO"];

/**
 * Vincula (o cambia) al vendedor con una persona y su respaldo. Sirve para «Confirmar» una sugerencia: el formulario ya trae al sugerido.
 * El PUT de la API REEMPLAZA el vínculo (lo omitido queda vacío), así que el formulario reenvía lo que NO edita (política y equipo de
 * respaldo, cargados por otra vía) en campos ocultos: guardar desde la pantalla no los borra.
 */
export async function vincularAction(persona: string, vendedorRef: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!REF_VALIDA(vendedorRef)) return { error: "Ese vendedor no es válido." };
  const usuario = texto(formData, "usuario_id");
  const respaldo = texto(formData, "respaldo_usuario_id");
  const politica = texto(formData, "politica");
  const respaldoEquipo = texto(formData, "respaldo_equipo_id");
  if (!UUID.test(usuario)) return { error: "Elegí la persona que atiende a este vendedor." };
  if (respaldo && !UUID.test(respaldo)) return { error: "Ese respaldo no es válido." };
  if (respaldo === usuario) return { error: "El respaldo tiene que ser otra persona." };
  if (respaldoEquipo && !UUID.test(respaldoEquipo)) return { error: "Ese equipo de respaldo no es válido." };
  if (politica && !POLITICAS.includes(politica)) return { error: "Esa política de ausencia no es válida." };
  const r = await llamar("PUT", `vinculos/${encodeURIComponent(vendedorRef)}`, { usuario_id: usuario, respaldo_usuario_id: respaldo || null, respaldo_equipo_id: respaldoEquipo || null, politica: politica || null }, "No pudimos guardar el vínculo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  return { hecho: "Guardamos el vínculo." };
}

export async function desvincularAction(persona: string, vendedorRef: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!REF_VALIDA(vendedorRef)) return { error: "Ese vendedor no es válido." };
  const r = await llamar("DELETE", `vinculos/${encodeURIComponent(vendedorRef)}`, undefined, "No pudimos quitar el vínculo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  return { hecho: "Quitamos el vínculo. Las conversaciones de sus clientes ya no le llegan por este vendedor." };
}

export type EstadoConfirmar = EstadoAccion & { detalle?: { vendedor_ref: string; nombre: string; estado: "confirmado" | "omitido" | "fallido"; motivo: string | null }[] };

/** Confirma todas las sugeridas. Una falla de un vendedor no frena al resto: se dice el resultado de cada uno. */
export async function confirmarSugeridasAction(persona: string): Promise<EstadoConfirmar> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const r = await llamar<{ confirmados: number; omitidos: number; fallidos?: number; resultados?: { vendedor_ref: string; nombre: string; estado: "confirmado" | "omitido" | "fallido"; motivo: string | null }[] }>(
    "POST",
    "vinculos/confirmar-sugeridas",
    undefined,
    "No pudimos confirmar las sugeridas ahora. Probá de nuevo en un momento.",
  );
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  const { confirmados, omitidos, fallidos = 0, resultados = [] } = r.datos;
  const partes = [`${confirmados} ${confirmados === 1 ? "confirmado" : "confirmados"}`];
  if (omitidos > 0) partes.push(`${omitidos} ${omitidos === 1 ? "omitido" : "omitidos"}`);
  if (fallidos > 0) partes.push(`${fallidos} ${fallidos === 1 ? "falló" : "fallaron"}`);
  return { hecho: `Resultado: ${partes.join(", ")}.`, detalle: resultados.filter((x) => x.estado !== "confirmado").map(({ vendedor_ref, nombre, estado, motivo }) => ({ vendedor_ref, nombre, estado, motivo })), ...(fallidos > 0 && confirmados === 0 ? { error: "No se pudo confirmar ninguna." } : {}) };
}

/**
 * Le da a la persona acceso a la bandeja de Chatwoot (solo ADMIN; la API es idempotente). Sin acceso no puede recibir
 * conversaciones aunque esté vinculada a un vendedor.
 */
export async function darAccesoAction(persona: string, usuarioId: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  const r = await llamar("POST", `personas/${usuarioId}/dar-acceso`, undefined, "No pudimos dar el acceso ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  return { hecho: "Listo: ya tiene acceso a la bandeja y puede recibir conversaciones. Falta que fije su contraseña: usá «Enviar acceso por correo»." };
}

/** Chatwoot le manda a la persona el correo para fijar su contraseña (solo ADMIN). Un 409 trae el motivo en castellano y se muestra tal cual. */
export async function enviarAccesoAction(persona: string, usuarioId: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  if (!UUID.test(usuarioId)) return { error: "Esa persona no es válida." };
  const r = await llamar("POST", `personas/${usuarioId}/enviar-acceso`, undefined, "No pudimos enviar el correo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  return { hecho: "Le enviamos un correo para que entre a la bandeja." };
}
