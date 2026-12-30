"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { CLAVE_GENERAL, ajustesValidos, limpiarCambio, validarCambio, type AjustesGuia, type CambioGuia } from "@/lib/guia-venta";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { irASinAccesoSi403 } from "@/lib/panel";
import { exigirPersona } from "@/lib/persona-del-panel";

/** Lo que contesta cada acción de la guía de venta. `campo`: el de un 400 de la API, para mostrar el error al lado. */
export type EstadoGuiaAccion = { error?: string; hecho?: string; recargar?: boolean; campo?: string };

const PANTALLA = "/bot/guia";
const FALLO = "No pudimos guardar ahora. Probá de nuevo en un momento.";
/** La clave viaja en la URL de la API: nada de barras ni puntos. */
const CLAVE = /^[\w-]{1,64}$/;
const CLAVE_INVALIDA: EstadoGuiaAccion = { error: "Esa categoría no es válida. Recargá la página." };

function error(e: unknown): EstadoGuiaAccion {
  irASinAccesoSi403(e);
  if (e instanceof ErrorApi) {
    const cuerpo = (typeof e.cuerpo === "object" && e.cuerpo !== null ? e.cuerpo : {}) as { codigo?: unknown; campo?: unknown };
    if (e.status === 429) {
      if (cuerpo.codigo !== "ESPERAR") return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
      const segundos = Number(e.reintentarEn);
      const espera = segundos > 0 ? `en ${Math.ceil(segundos / 60)} min` : "en unos minutos";
      return { error: `Ya pediste sugerencias hace poco (se puede una vez cada 10 minutos). Probá de nuevo ${espera}.` };
    }
    if (e.status === 404) return { error: "Esta guía ya no está. Recargá la página para ver la lista al día.", recargar: true };
    if (e.status === 400) return { error: mensajeDeApi(e, "Revisá lo que cargaste."), ...(typeof cuerpo.campo === "string" ? { campo: cuerpo.campo } : {}) };
  }
  return { error: mensajeDeApi(e, FALLO) };
}

/** Lo común: de quién es la pantalla, una llamada a `/panel/bot/guia<ruta>` y releer. */
async function escribir(persona: string, metodo: "POST" | "PATCH" | "DELETE", ruta: string, cuerpo: unknown, hecho: string): Promise<EstadoGuiaAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    await apiFetch(`/panel/bot/guia${ruta}`, { method: metodo, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) });
  } catch (e) {
    return error(e);
  }
  revalidatePath(PANTALLA);
  return { hecho };
}

export async function activarGuiaDeVentaAction(persona: string, activa: boolean): Promise<EstadoGuiaAccion> {
  return escribir(persona, "PATCH", "", { activa: activa === true }, activa ? "Encendiste la guía de venta." : "Apagaste la guía de venta.");
}

export async function guardarAjustesDeGuiaAction(persona: string, ajustes: AjustesGuia): Promise<EstadoGuiaAccion> {
  if (!ajustesValidos(ajustes)) return { error: "Revisá los ajustes: hay un valor que no es válido." };
  const { max_opciones, preguntar_antes, max_preguntas } = ajustes;
  return escribir(persona, "PATCH", "", { ajustes: { max_opciones, preguntar_antes, max_preguntas } }, "Guardamos los ajustes.");
}

export async function activarCategoriaAction(persona: string, clave: string, activa: boolean): Promise<EstadoGuiaAccion> {
  if (!CLAVE.test(clave)) return CLAVE_INVALIDA;
  return escribir(persona, "PATCH", `/${clave}`, { activa: activa === true }, activa ? "Guía encendida." : "Guía apagada.");
}

/**
 * Guardar lo editado. `borrador`: se partió de la sugerencia de la IA («Editar antes de usar»): además se enciende y se descarta el borrador.
 */
export async function guardarGuiaAction(persona: string, clave: string, datos: CambioGuia, borrador = false): Promise<EstadoGuiaAccion> {
  if (!CLAVE.test(clave)) return CLAVE_INVALIDA;
  const cambio = limpiarCambio(datos);
  const mal = validarCambio(cambio);
  if (mal) return { error: mal.general ?? mal.consejo ?? mal.priorizar ?? Object.values(mal.preguntas ?? {})[0] };
  const r = await escribir(persona, "PATCH", `/${clave}`, borrador ? { ...cambio, activa: true } : cambio, borrador ? "Guardamos tu versión y el bot ya la usa." : "Guardamos la guía.");
  if (!borrador || r.error) return r;
  const descarte = await escribir(persona, "DELETE", `/${clave}/sugerida`, undefined, "");
  return descarte.error ? { hecho: "Guardamos tu versión, pero el borrador no se pudo descartar: descartalo desde la tarjeta." } : r;
}

export async function aceptarSugerenciaAction(persona: string, clave: string): Promise<EstadoGuiaAccion> {
  if (!CLAVE.test(clave)) return CLAVE_INVALIDA;
  return escribir(persona, "POST", `/${clave}/aceptar`, undefined, "Listo: el bot ya usa la sugerencia.");
}

export async function descartarSugerenciaAction(persona: string, clave: string): Promise<EstadoGuiaAccion> {
  if (!CLAVE.test(clave)) return CLAVE_INVALIDA;
  return escribir(persona, "DELETE", `/${clave}/sugerida`, undefined, "Descartamos la sugerencia.");
}

/** Sin `clave` (o `""`): todas las que no tienen guía. */
export async function sugerirGuiaAction(persona: string, clave = ""): Promise<EstadoGuiaAccion> {
  if (clave && clave !== CLAVE_GENERAL && !CLAVE.test(clave)) return CLAVE_INVALIDA;
  return escribir(persona, "POST", "/sugerir", clave ? { clave } : {}, "La IA está armando la sugerencia. Vas a verla como borrador: el bot no la usa hasta que la aceptes.");
}
