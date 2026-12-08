"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorApi, apiFetch } from "@/lib/api";
import { texto } from "@/lib/formulario";
import { DIAS_DEL_BOT, RUBROS_DEL_BOT, irASinAccesoSi403, type DatosClienteDelBot, type FacturaDelBot, type HorarioDelBot, type PagoSugeridoDelBot, type RubroDelBot, type UbicacionDelBot } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";
import { FACTURAS_DEL_BOT, MAX_INFORMACION, METODOS_ONLINE_DEL_BOT, MAX_INSTRUCCIONES, MENSAJE_TOPE_PEDIDOS, UBICACIONES_DEL_BOT, leerTopePedidos } from "./limites";

/**
 * Guardar la configuración del bot de la propia empresa (`PUT /panel/bot`). Reglas del archivo:
 * - La sesión se juzga por la cookie antes de llamar a la API; la empresa la pone la sesión.
 * - Un día marcado «Cerrado» (o sin horas) no viaja en el horario: la API entiende "ausente" como cerrado.
 * - Las herramientas viajan como lista de nombres (`herramienta`); una no disponible pero prendida llega por un campo oculto y se conserva.
 * - El tope de pedidos por cliente es opcional en la API: si el formulario no lo manda, no viaja y se conserva el actual.
 * - Los datos que pide al cliente (`datos_cliente`) viajan completos sólo si el formulario los trae (`dc_factura`/`dc_ubicacion`); una API vieja no los manda y entonces no se envían.
 * - El pago sugerido (`pago_medio`/`pago_metodo`, vacío = ninguno) viaja completo sólo si el formulario lo trae: sin lectura de los medios de la tienda, o con una API vieja, no se envía.
 * - El 400 de la API trae un `message` pensado para la persona: es el único cuerpo que se muestra.
 */
export type EstadoBot = { error?: string; guardado?: boolean };

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function guardarBotAction(_previo: EstadoBot, formData: FormData): Promise<EstadoBot> {
  if (!(await leerSesion())) redirect("/entrar");

  const instrucciones = texto(formData, "instrucciones");
  if (instrucciones.length > MAX_INSTRUCCIONES) return { error: `Las instrucciones pueden tener hasta ${MAX_INSTRUCCIONES} caracteres.` };

  const informacion = texto(formData, "informacion");
  if (informacion.length > MAX_INFORMACION) return { error: `La información del negocio puede tener hasta ${MAX_INFORMACION} caracteres.` };
  const rubro = (texto(formData, "rubro") || "OTRO") as RubroDelBot;
  if (!RUBROS_DEL_BOT.includes(rubro)) return { error: "Elegí un rubro de la lista." };
  const textoTope = formData.get("max_pedidos_24h");
  let tope: number | undefined;
  if (typeof textoTope === "string") {
    const n = leerTopePedidos(textoTope);
    if (n === null) return { error: MENSAJE_TOPE_PEDIDOS };
    tope = n;
  }
  let datosCliente: DatosClienteDelBot | undefined;
  const factura = formData.get("dc_factura");
  const ubicacion = formData.get("dc_ubicacion");
  if (factura !== null || ubicacion !== null) {
    if (!(FACTURAS_DEL_BOT as readonly unknown[]).includes(factura)) return { error: "Elegí una opción válida para la factura con RUC." };
    if (!(UBICACIONES_DEL_BOT as readonly unknown[]).includes(ubicacion)) return { error: "Elegí una opción válida para la ubicación de delivery." };
    datosCliente = { cedula: formData.get("dc_cedula") !== null, factura: factura as FacturaDelBot, ubicacion: ubicacion as UbicacionDelBot };
  }
  let pagoSugerido: PagoSugeridoDelBot | undefined;
  const pagoMedio = formData.get("pago_medio");
  if (typeof pagoMedio === "string") {
    const metodo = formData.get("pago_metodo");
    const metodoTexto = typeof metodo === "string" ? metodo : "";
    if (metodoTexto !== "" && !(METODOS_ONLINE_DEL_BOT as readonly string[]).includes(metodoTexto)) return { error: "Elegí una forma de pago online válida." };
    pagoSugerido = { medio_id: pagoMedio === "" ? null : pagoMedio, metodo: pagoMedio === "" || metodoTexto === "" ? null : (metodoTexto as PagoSugeridoDelBot["metodo"]) };
  }
  const herramientas = [...new Set(formData.getAll("herramienta").filter((h): h is string => typeof h === "string" && h !== ""))];

  const horario: HorarioDelBot = {};
  for (const dia of DIAS_DEL_BOT) {
    if (formData.get(`${dia}_cerrado`) !== null) continue;
    const desdes = formData.getAll(`${dia}_desde`).map((v) => (typeof v === "string" ? v : ""));
    const hastas = formData.getAll(`${dia}_hasta`).map((v) => (typeof v === "string" ? v : ""));
    const rangos: { desde: string; hasta: string }[] = [];
    for (let i = 0; i < Math.max(desdes.length, hastas.length); i++) {
      const desde = desdes[i] ?? "";
      const hasta = hastas[i] ?? "";
      if (!desde && !hasta) continue;
      if (!HORA.test(desde) || !HORA.test(hasta)) return { error: "Completá las horas de cada día abierto, o marcalo como cerrado." };
      if (desde >= hasta) return { error: "En cada día, la hora de apertura tiene que ser anterior a la de cierre." };
      rangos.push({ desde, hasta });
    }
    if (rangos.length) horario[dia] = rangos;
  }

  try {
    await apiFetch("/panel/bot", {
      method: "PUT",
      body: JSON.stringify({ activo: formData.get("activo") !== null, rubro, instrucciones, informacion, horario, herramientas, ...(tope === undefined ? {} : { max_pedidos_24h: tope }), ...(datosCliente ? { datos_cliente: datosCliente } : {}), ...(pagoSugerido ? { pago_sugerido: pagoSugerido } : {}) }),
    });
  } catch (error) {
    irASinAccesoSi403(error);
    if (error instanceof ErrorApi && error.status === 400) return { error: mensajeDe400(error.cuerpo) };
    if (error instanceof ErrorApi && error.status === 429) return { error: "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo." };
    return { error: "No pudimos guardar los cambios ahora. Probá de nuevo en un momento." };
  }
  revalidatePath("/bot");
  return { guardado: true };
}

function mensajeDe400(cuerpo: unknown): string {
  const m = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { message?: unknown }).message : undefined;
  const texto = Array.isArray(m) ? m.filter((x) => typeof x === "string").join(" ") : m;
  return typeof texto === "string" && texto ? texto : "No se pudo guardar: revisá los datos.";
}
