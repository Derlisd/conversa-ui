"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { type AceptarAprendizaje, faltaParaAgregar, preguntas } from "@/lib/aprender";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

export type EstadoAprenderAccion = { error?: string; hecho?: string; recargar?: boolean };

/** Viaja en la URL de la API. */
const ID = /^[0-9a-f-]{36}$/i;
const INVALIDO: EstadoAprenderAccion = { error: "Ese tema no es válido. Recargá la página." };

async function escribir(persona: string, ruta: string, cuerpo: unknown, hecho: string, method: "POST" | "PATCH" | "DELETE" = "POST"): Promise<EstadoAprenderAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    await apiFetch(`/panel/bot/aprender/${ruta}`, { method, ...(cuerpo === undefined ? {} : { body: cuerpo instanceof FormData ? cuerpo : JSON.stringify(cuerpo) }) });
  } catch (e) {
    return fallo(e);
  }
  // Lo agregado se ve también en la pantalla del bot.
  revalidatePath("/bot", "layout");
  return { hecho };
}

function fallo(e: unknown): EstadoAprenderAccion {
  irASinAccesoSi403(e);
  if (e instanceof ErrorApi && e.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
  if (e instanceof ErrorApi && e.status === 404) return { error: "Este tema ya no está. Recargá la página para ver la lista al día.", recargar: true };
  return { error: mensajeDeApi(e, "No pudimos guardar ahora. Probá de nuevo en un momento.") };
}

export async function analizarAction(persona: string): Promise<EstadoAprenderAccion> {
  return escribir(persona, "analizar", undefined, "");
}

export async function agregarAlBotAction(persona: string, id: string, datos: AceptarAprendizaje): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  const falta = faltaParaAgregar(datos);
  if (falta) return { error: falta };
  return escribir(persona, `${id}/aceptar`, datos, "Listo: el bot ya lo usa.");
}

export async function descartarTemaAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/descartar`, undefined, "Descartado: no vuelve a aparecer aunque lo pregunten de nuevo.");
}

export async function recuperarTemaAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/recuperar`, undefined, "Volvió a la lista.");
}

const LEYENDO = "Lo estamos leyendo: las preguntas van a aparecer abajo para que las apruebes.";

export async function leerPaginaAction(persona: string, url: string): Promise<EstadoAprenderAccion> {
  if (typeof url !== "string" || !url.trim()) return { error: "Escribí la dirección de tu página." };
  return escribir(persona, "fuentes/web", { url: url.trim() }, LEYENDO);
}

export async function leerTextoAction(persona: string, texto: string): Promise<EstadoAprenderAccion> {
  if (typeof texto !== "string" || !texto.trim()) return { error: "Pegá el texto." };
  return escribir(persona, "fuentes/texto", { texto }, LEYENDO);
}

export async function leerArchivoAction(persona: string, datos: FormData): Promise<EstadoAprenderAccion> {
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return { error: "Elegí un archivo PDF o TXT." };
  const cuerpo = new FormData();
  cuerpo.set("archivo", archivo, archivo.name);
  return escribir(persona, "fuentes/archivo", cuerpo, LEYENDO);
}

export async function releerMaterialAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `fuentes/${id}/releer`, undefined, "");
}

export async function quitarMaterialAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `fuentes/${id}`, undefined, "", "DELETE");
}

/** Suma de una vez las respuestas sugeridas, tal como están guardadas. */
export async function agregarVariasAction(persona: string, ids: string[]): Promise<EstadoAprenderAccion> {
  if (!Array.isArray(ids) || !ids.length || !ids.every((i) => ID.test(i))) return INVALIDO;
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  let r: { agregadas: number; sin_lugar: number };
  try {
    r = await apiFetch("/panel/bot/aprender/aceptar-varios", { method: "POST", body: JSON.stringify({ ids }) });
  } catch (e) {
    return fallo(e);
  }
  revalidatePath("/bot", "layout");
  const hecho = `Agregamos ${preguntas(r.agregadas)}: el bot ya las usa.`;
  return r.sin_lugar ? { error: `${r.agregadas ? `${hecho} ` : ""}${preguntas(r.sin_lugar)} no entraron: «Información del negocio» está llena. Acortala en Bot.` } : { hecho };
}

/** `respuesta: null`: la página ya no lo dice y se le quita al bot. */
export async function actualizarRespuestaAction(persona: string, id: string, respuesta: string | null): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/actualizar`, respuesta === null ? {} : { respuesta }, "Listo: el bot ya contesta lo nuevo.");
}

export async function mantenerRespuestaAction(persona: string, id: string): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `${id}/mantener`, undefined, "");
}

export async function revisarCadaSemanaAction(persona: string, id: string, revisar: boolean): Promise<EstadoAprenderAccion> {
  if (!ID.test(id)) return INVALIDO;
  return escribir(persona, `fuentes/${id}`, { revisar: revisar === true }, "", "PATCH");
}
