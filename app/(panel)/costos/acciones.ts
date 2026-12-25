"use server";

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import type { EstadoTopes } from "@/lib/costos";
import { formatearNumero } from "@/lib/formato";
import { texto, type EstadoAccion } from "@/lib/formulario";
import { exigirPersona } from "@/lib/persona-del-panel";
import { errorDeCostos } from "./errores";

/**
 * Acciones de la pantalla de costos (solo ADMIN: la API lo juzga). Reglas del archivo:
 * - La empresa sale de la sesión, nunca del formulario.
 * - **La clave de IA entra y no vuelve:** no se guarda, no se loguea ni viaja a la URL, y el estado que devuelven estas acciones
 *   nunca la contiene (ni dentro de un texto de error de la API).
 * - «Sin tope» es `null`. Los valores se validan acá antes de llamar a la API.
 */

const FALLO_TOPES = "No pudimos guardar los topes ahora. Probá de nuevo en un momento.";
const FALLO_CLAVE = "No pudimos guardar la clave ahora. Probá de nuevo en un momento.";

/** «25,5» y «1.000,50» (es-PY) o «25.5» (punto decimal); «1.250.000» son miles. Devuelve el texto decimal de la API. */
function decimalDeEntrada(v: string): string {
  if (v.includes(",")) return v.replace(/\./g, "").replace(",", ".");
  return /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, "") : v;
}

export async function guardarTopesAction(persona: string, _previo: EstadoTopes, formData: FormData): Promise<EstadoTopes> {
  const rechazo = await exigirPersona(persona);
  const campos = texto(formData, "campos").split(",");
  const alAgotar = texto(formData, "al_agotar");
  const crudoExtra = texto(formData, "tope_extra_empresa");
  const crudoClave = texto(formData, "tope_clave_propia_usd");
  // Lo escrito vuelve con el error: la persona no pierde lo que tipeó ni vuelve a «Sin tope».
  const valores = { al_agotar: alAgotar, tope_extra_empresa: crudoExtra, tope_clave_propia_usd: crudoClave };
  if (rechazo) return { ...rechazo, valores };
  const cuerpo: { al_agotar?: "DERIVAR" | "EXTRA"; tope_extra_empresa?: number | null; tope_clave_propia_usd?: string | null } = {};

  if (alAgotar) {
    if (alAgotar !== "DERIVAR" && alAgotar !== "EXTRA") return { error: "Elegí qué hacer cuando se acaben las respuestas incluidas.", campo: "al_agotar", valores };
    cuerpo.al_agotar = alAgotar;
  }
  if (campos.includes("extra")) {
    const v = crudoExtra.trim();
    if (v === "") cuerpo.tope_extra_empresa = null;
    else if (!/^\d{1,7}$/.test(v) || Number(v) > 1_000_000) return { error: "El tope de respuestas extra tiene que ser un número entero, de 0 en adelante. Para no poner tope, dejalo vacío.", campo: "extra", valores };
    else cuerpo.tope_extra_empresa = Number(v);
  }
  if (campos.includes("clave")) {
    const v = decimalDeEntrada(crudoClave.trim());
    if (v === "") cuerpo.tope_clave_propia_usd = null;
    else if (!/^\d{1,14}(\.\d{1,4})?$/.test(v) || Number(v) <= 0) return { error: "El tope con tu clave propia tiene que ser un monto en dólares mayor a 0, con hasta 4 decimales. Para no poner tope, dejalo vacío.", campo: "clave", valores };
    else cuerpo.tope_clave_propia_usd = v;
  }
  if (Object.keys(cuerpo).length === 0) return { error: "No hay nada para guardar.", valores };

  try {
    await apiFetch("/panel/costos/topes", { method: "PUT", body: JSON.stringify(cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 400) {
      const maximo = (error.cuerpo as { tope_extra_maximo?: unknown } | null)?.tope_extra_maximo;
      if (typeof maximo === "number") return { error: `Tu plan permite hasta ${formatearNumero(maximo)} respuestas extra por mes.`, campo: "extra", valores };
    }
    const e = errorDeCostos(error, FALLO_TOPES);
    const campo = error instanceof ErrorApi && error.status === 409 ? "al_agotar" : undefined;
    return { ...e, ...(campo ? { campo } : {}), valores };
  }
  revalidatePath("/costos");
  return { hecho: "Guardamos tus topes." };
}

/** La forma que acepta la API (`GuardarClaveIaDto`): hasta 200 caracteres y ningún espacio. */
const FORMA_CLAVE = /^\S{1,200}$/;

export async function guardarClaveAction(persona: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  const clave = texto(formData, "clave").trim();
  if (!FORMA_CLAVE.test(clave)) return { error: "Pegá la clave completa: hasta 200 caracteres y sin espacios." };
  try {
    await apiFetch("/panel/costos/clave-ia", { method: "PUT", body: JSON.stringify({ clave }) });
  } catch (error) {
    return errorDeCostos(error, FALLO_CLAVE, [clave]);
  }
  revalidatePath("/costos");
  return { hecho: "Probamos la clave y la guardamos. Desde ahora, las respuestas de IA usan tu cuenta del proveedor." };
}

export async function probarClaveAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  let estado: { estado?: unknown; motivo?: unknown } | undefined;
  try {
    estado = await apiFetch("/panel/costos/clave-ia/probar", { method: "POST" });
  } catch (error) {
    return errorDeCostos(error, "No pudimos probar la clave ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/costos");
  if (estado?.estado === "RECHAZADA") {
    return { error: estado.motivo === "SIN_SALDO" ? "La clave no tiene saldo. Cargá saldo en tu cuenta del proveedor y probá de nuevo." : "El proveedor no aceptó la clave. Guardá una nueva." };
  }
  return { hecho: "La clave funciona." };
}

export async function borrarClaveAction(persona: string): Promise<EstadoAccion> {
  const rechazo = await exigirPersona(persona);
  if (rechazo) return rechazo;
  try {
    await apiFetch("/panel/costos/clave-ia", { method: "DELETE" });
  } catch (error) {
    return errorDeCostos(error, "No pudimos borrar la clave ahora. Probá de nuevo en un momento.");
  }
  revalidatePath("/costos");
  return { hecho: "Borramos la clave. Las respuestas vuelven a usar el plan de Novasis." };
}
