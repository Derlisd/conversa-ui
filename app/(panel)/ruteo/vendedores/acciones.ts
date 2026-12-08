"use server";

import { revalidatePath } from "next/cache";
import { texto, UUID, type EstadoAccion } from "@/lib/formulario";
import { llamar } from "../llamar";

/** Vínculos vendedor ↔ persona (ADMIN). El código de migración lo genera la API la primera vez y no cambia. */

const REF_VALIDA = (ref: string) => ref.length >= 1 && ref.length <= 120;
const POLITICAS = ["ESPERAR", "RESPALDO"];

/** Vincula (o cambia) al vendedor con una persona, con su respaldo y política de ausencia opcionales. Sirve para «Confirmar» una sugerencia: el formulario ya trae al sugerido. */
export async function vincularAction(vendedorRef: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  if (!REF_VALIDA(vendedorRef)) return { error: "Ese vendedor no es válido." };
  const persona = texto(formData, "usuario_id");
  const respaldo = texto(formData, "respaldo_usuario_id");
  const politica = texto(formData, "politica");
  if (!UUID.test(persona)) return { error: "Elegí la persona que atiende a este vendedor." };
  if (respaldo && !UUID.test(respaldo)) return { error: "Ese respaldo no es válido." };
  if (respaldo === persona) return { error: "El respaldo tiene que ser otra persona." };
  if (politica && !POLITICAS.includes(politica)) return { error: "Esa política de ausencia no es válida." };
  const r = await llamar("PUT", `vinculos/${encodeURIComponent(vendedorRef)}`, { usuario_id: persona, respaldo_usuario_id: respaldo || null, politica: politica || null }, "No pudimos guardar el vínculo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  return { hecho: "Guardamos el vínculo." };
}

export async function desvincularAction(vendedorRef: string): Promise<EstadoAccion> {
  if (!REF_VALIDA(vendedorRef)) return { error: "Ese vendedor no es válido." };
  const r = await llamar("DELETE", `vinculos/${encodeURIComponent(vendedorRef)}`, undefined, "No pudimos quitar el vínculo ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath("/ruteo/vendedores");
  return { hecho: "Quitamos el vínculo. Las conversaciones de sus clientes ya no le llegan por este vendedor." };
}

export type EstadoConfirmar = EstadoAccion & { detalle?: { nombre: string; estado: "confirmado" | "omitido" | "fallido"; motivo: string | null }[] };

/** Confirma todas las sugeridas. Una falla de un vendedor no frena al resto: se dice el resultado de cada uno. */
export async function confirmarSugeridasAction(): Promise<EstadoConfirmar> {
  const r = await llamar<{ confirmados: number; omitidos: number; fallidos?: number; resultados?: { nombre: string; estado: "confirmado" | "omitido" | "fallido"; motivo: string | null }[] }>(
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
  return { hecho: `Resultado: ${partes.join(", ")}.`, detalle: resultados.filter((x) => x.estado !== "confirmado").map(({ nombre, estado, motivo }) => ({ nombre, estado, motivo })), ...(fallidos > 0 && confirmados === 0 ? { error: "No se pudo confirmar ninguna." } : {}) };
}
