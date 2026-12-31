"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- firma fija (previo, datos) de `useActionState` */

import { revalidatePath } from "next/cache";
import { ErrorApi, apiFetch } from "@/lib/api";
import { nombreDeMes } from "@/lib/costos";
import { MES } from "@/lib/costos-operador";
import { mensajeDeApi } from "@/lib/mensaje-api";
import { MEDIANOCHE_ASUNCION } from "@/lib/ruteo-fechas";
import { UUID, exigirSesion, textoDe, type EstadoAccion } from "../accion";
import { EXPLICACION_CLAVE_PROPIA, armarCondiciones, campoDelError, type CampoCondiciones } from "./condiciones-cuerpo";

/**
 * Acciones de los costos del holding. La empresa y el canal viajan atados con `bind` (nunca por un campo editable). Los 400 y 409 de la
 * API traen su regla en castellano y se muestran junto al campo que la causó. Nada de esto devuelve ni registra datos de la empresa.
 */

const PAGINAS = ["/costos-empresas", "/costos-empresas/tarifas"] as const;
const refrescar = () => PAGINAS.forEach((p) => revalidatePath(p));

function primerMensaje(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null || !("message" in cuerpo)) return null;
  const m = (cuerpo as { message: unknown }).message;
  const t = Array.isArray(m) ? m.find((x): x is string => typeof x === "string") : m;
  return typeof t === "string" && t.trim() && t.length <= 300 ? t.trim() : null;
}

// ---- condiciones ------------------------------------------------------------------------------------------------------

export type EstadoCondiciones = { hecho?: string; error?: string; campo?: CampoCondiciones };

export async function guardarCondiciones(tenantId: string, _previo: EstadoCondiciones, formData: FormData): Promise<EstadoCondiciones> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  const armado = armarCondiciones(formData);
  if ("error" in armado) return { error: armado.error, campo: armado.campo };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/costos/condiciones`, { method: "PUT", body: JSON.stringify(armado.cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && (error.status === 400 || error.status === 409)) {
      const mensaje = primerMensaje(error.cuerpo);
      if (mensaje) {
        const campo = campoDelError(mensaje);
        const claveEnJuego = error.status === 409 && /clave propia/i.test(mensaje);
        return { error: claveEnJuego ? EXPLICACION_CLAVE_PROPIA : mensaje, ...(campo ? { campo } : {}) };
      }
    }
    return { error: mensajeDeApi(error, "No pudimos guardar las condiciones ahora. Probá de nuevo en un momento.", { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath(`/empresas/${tenantId}/costos`);
  refrescar();
  return { hecho: "Guardamos las condiciones." };
}

// ---- cuenta de Meta del canal ----------------------------------------------------------------------------------------

const CUENTA_META_CAMBIADA = "Otro operador cambió esta cuenta; recargá para ver los datos nuevos.";

export type EstadoCuentaMeta = { hecho?: string; error?: string; campo?: "zona_horaria" | "moneda" };

export async function guardarCuentaMeta(tenantId: string, canalId: string, _previo: EstadoCuentaMeta, formData: FormData): Promise<EstadoCuentaMeta> {
  await exigirSesion();
  if (!UUID.test(tenantId) || !UUID.test(canalId)) return { error: "Ese canal ya no existe. Recargá la pantalla." };
  const zona = textoDe(formData, "zona_horaria").trim();
  const moneda = textoDe(formData, "moneda").trim().toUpperCase();
  if (zona !== "" && !/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+){1,2}$|^UTC$/.test(zona)) return { error: "La zona va como Región/Ciudad, por ejemplo America/Asuncion.", campo: "zona_horaria" };
  if (moneda !== "" && !/^[A-Z]{3}$/.test(moneda)) return { error: "La moneda va en tres letras, por ejemplo USD.", campo: "moneda" };
  // La API exige los dos campos (`CuentaMetaDto`): viajan siempre, con lo guardado (el formulario lo trae precargado) más lo que se
  // cambió, así que guardar uno no toca el otro. Vacío es `null`: borrar uno que tenía valor es explícito y la pantalla lo avisa antes.
  if (zona === textoDe(formData, "zona_horaria_guardada").trim() && moneda === textoDe(formData, "moneda_guardada").trim().toUpperCase()) {
    return { error: "No cambiaste nada: no hay nada que guardar." };
  }
  // La versión leída: lo guardado al cargar la pantalla. Si otro operador cambió la cuenta en el medio, la API responde 409 y no se pisa.
  const leida = (campo: string) => textoDe(formData, campo).trim() || null;
  const anterior = formData.has("zona_horaria_guardada") && formData.has("moneda_guardada") ? { anterior: { zona_horaria: leida("zona_horaria_guardada"), moneda: leida("moneda_guardada") } } : {};
  const cuerpo = { zona_horaria: zona === "" ? null : zona, moneda: moneda === "" ? null : moneda, ...anterior };
  try {
    await apiFetch(`/operador/canales/${canalId}/cuenta-meta`, { method: "PATCH", body: JSON.stringify(cuerpo) });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 409) {
      // El 409 de la versión; otro 409 (p. ej. un canal que no es de Meta) trae su propia regla.
      const regla = primerMensaje(error.cuerpo);
      return { error: !regla || /otro operador/i.test(regla) ? CUENTA_META_CAMBIADA : regla };
    }
    const mensaje = error instanceof ErrorApi && error.status === 400 ? primerMensaje(error.cuerpo) : null;
    if (mensaje) return { error: mensaje, campo: /moneda/i.test(mensaje) ? "moneda" : "zona_horaria" };
    return { error: mensajeDeApi(error, "No pudimos guardar la cuenta de Meta ahora. Probá de nuevo en un momento.", { 404: "Ese canal ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath(`/empresas/${tenantId}/costos`);
  return { hecho: "Guardamos la cuenta de Meta. Rige para lo que se asiente de ahora en adelante." };
}

// ---- tarifas ----------------------------------------------------------------------------------------------------------

export type EstadoTarifa = { hecho?: string; error?: string; campo?: string };

const DECIMAL = /^\d+(\.\d+)?$/;
const coma = (v: string) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);

function campoDeTarifa(m: string): string | undefined {
  const t = m.toLowerCase();
  if (t.includes("ya hay una tarifa")) return "vigente_desde";
  if (t.includes("precio de salida")) return "precio_salida";
  if (t.includes("precio")) return "precio_entrada";
  if (t.includes("gratis")) return "gratis_por_mes";
  if (t.includes("moneda")) return "moneda";
  if (t.includes("fecha") || t.includes("vigente")) return "vigente_desde";
  if (t.includes("prefijo")) return "prefijos";
  if (t.includes("mercado")) return "mercado";
  if (t.includes("nota")) return "nota";
  if (t.includes("clave") || t.includes("par de monedas") || t.includes("categoría")) return "clave";
  return undefined;
}

export async function crearTarifa(_previo: EstadoTarifa, formData: FormData): Promise<EstadoTarifa> {
  await exigirSesion();
  const tipo = textoDe(formData, "tipo");
  if (tipo !== "IA" && tipo !== "META" && tipo !== "CAMBIO") return { error: "Elegí el tipo de tarifa.", campo: "tipo" };
  const clave = textoDe(formData, "clave").trim();
  if (!clave) return { error: tipo === "IA" ? "Falta el modelo." : tipo === "META" ? "Elegí la categoría de Meta." : "Falta el par de monedas, por ejemplo USD/PYG.", campo: "clave" };
  const precio = coma(textoDe(formData, "precio_entrada").trim());
  if (!DECIMAL.test(precio)) return { error: "El precio tiene que ser un número, por ejemplo 0,0350.", campo: "precio_entrada" };
  const salidaCruda = coma(textoDe(formData, "precio_salida").trim());
  if (salidaCruda !== "" && !DECIMAL.test(salidaCruda)) return { error: "El precio de salida tiene que ser un número.", campo: "precio_salida" };
  const gratisCrudo = textoDe(formData, "gratis_por_mes").trim();
  if (gratisCrudo !== "" && !/^\d{1,9}$/.test(gratisCrudo)) return { error: "Los mensajes gratis por mes son un número entero, de 0 en adelante.", campo: "gratis_por_mes" };
  const moneda = textoDe(formData, "moneda").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(moneda)) return { error: "La moneda va en tres letras, por ejemplo USD.", campo: "moneda" };
  const desde = textoDe(formData, "vigente_desde").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || Number.isNaN(Date.parse(desde))) return { error: "Elegí desde qué día rige la tarifa.", campo: "vigente_desde" };
  const prefijos = textoDe(formData, "prefijos").split(/[\s,;]+/).filter(Boolean);
  if (prefijos.some((p) => !/^\d{1,4}$/.test(p)) || new Set(prefijos).size !== prefijos.length) return { error: "Los prefijos son de 1 a 4 dígitos, separados por coma y sin repetir.", campo: "prefijos" };
  const mercado = textoDe(formData, "mercado").trim();
  const nota = textoDe(formData, "nota").trim();
  const cuerpo = {
    tipo, clave, precio_entrada: precio, moneda, vigente_desde: `${desde}${MEDIANOCHE_ASUNCION}`,
    ...(salidaCruda !== "" ? { precio_salida: salidaCruda } : {}),
    ...(gratisCrudo !== "" ? { gratis_por_mes: Number(gratisCrudo) } : {}),
    ...(prefijos.length ? { prefijos } : {}),
    ...(mercado ? { mercado } : {}),
    ...(nota ? { nota } : {}),
  };
  try {
    await apiFetch("/operador/tarifas", { method: "POST", body: JSON.stringify(cuerpo) });
  } catch (error) {
    const mensaje = error instanceof ErrorApi && (error.status === 400 || error.status === 409) ? primerMensaje(error.cuerpo) : null;
    if (mensaje) return { error: mensaje, ...(campoDeTarifa(mensaje) ? { campo: campoDeTarifa(mensaje) } : {}) };
    return { error: mensajeDeApi(error, "No pudimos guardar la tarifa ahora. Probá de nuevo en un momento.") };
  }
  refrescar();
  return { hecho: "Guardamos la tarifa. Para que valga en lo que ya está sin dato, usá «Completar lo que está sin dato»." };
}

export async function anularTarifa(id: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(id)) return { error: "Esa tarifa ya no existe. Recargá la pantalla." };
  try {
    await apiFetch(`/operador/tarifas/${id}/anular`, { method: "POST" });
  } catch (error) {
    return { error: mensajeDeApi(error, "No pudimos anular la tarifa ahora. Probá de nuevo en un momento.", { 404: "Esa tarifa ya no existe. Recargá la pantalla." }) };
  }
  refrescar();
  return { ok: true };
}

// ---- completar lo sin dato --------------------------------------------------------------------------------------------

/** `tenantId` vacío = todas las empresas. Pide confirmación en la pantalla (`AccionConDialogo`); acá solo se valida y se manda. */
export async function completarSinDato(tenantId: string, _previo: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  const mes = textoDe(formData, "mes");
  if (!MES.test(mes)) return { error: "Elegí un mes válido." };
  if (tenantId !== "" && !UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  let r: { completados?: unknown; pendientes?: unknown } | null;
  try {
    r = await apiFetch<{ completados?: unknown; pendientes?: unknown } | null>("/operador/costos/completar", { method: "POST", body: JSON.stringify({ mes, ...(tenantId ? { tenant_id: tenantId } : {}) }) });
  } catch (error) {
    return { error: mensajeDeApi(error, "No pudimos completar lo que está sin dato ahora. Probá de nuevo en un momento.", { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
  refrescar();
  if (tenantId) revalidatePath(`/empresas/${tenantId}/costos`);
  const n = cuantos(r?.completados);
  const quedan = cuantos(r?.pendientes);
  const costos = (x: number) => `${x} ${x === 1 ? "costo" : "costos"}`;
  const sinTarifa = `${quedan === 1 ? "Queda" : "Quedan"} ${costos(quedan)} sin dato. Casi siempre falta la tarifa vigente: cargala en Costos → Tarifas y volvé a probar.`;
  if (n === 0 && quedan === 0) return { ok: true, aviso: `No hay nada para completar: en ${nombreDeMes(mes)} no quedan costos sin dato.` };
  return { ok: true, aviso: [n > 0 ? `Completamos ${costos(n)} con la tarifa vigente.` : "", quedan > 0 ? sinTarifa : ""].filter(Boolean).join(" ") };
}

const cuantos = (v: unknown) => (typeof v === "number" ? v : 0);

// ---- borrar la clave propia de IA ---------------------------------------------------------------------------------------

/**
 * Deuda 80: el operador borra la clave propia de IA de una empresa (hace falta al apagar `IA_CLAVE_PROPIA_HABILITADA` con claves
 * guardadas). Las respuestas vuelven al plan de Novasis: la pantalla lo dice en su diálogo (`AccionConDialogo`) y esta acción manda
 * `?confirmar=true`. La API lo deja auditado con la empresa objetivo. No hace falta saber la clave, ni se muestra.
 */
export async function borrarClavePropia(tenantId: string, _previo: EstadoAccion, _formData: FormData): Promise<EstadoAccion> {
  await exigirSesion();
  if (!UUID.test(tenantId)) return { error: "Esa empresa ya no existe. Recargá la pantalla." };
  try {
    await apiFetch(`/operador/empresas/${tenantId}/costos/clave-ia?confirmar=true`, { method: "DELETE" });
  } catch (error) {
    return { error: mensajeDeApi(error, "No pudimos borrar la clave ahora. Probá de nuevo en un momento.", { 404: "Esa empresa ya no existe. Recargá la pantalla." }) };
  }
  revalidatePath(`/empresas/${tenantId}/costos`);
  refrescar();
  return { ok: true, aviso: "Borramos la clave. Las respuestas de esa empresa vuelven a usar el plan de Novasis." };
}
