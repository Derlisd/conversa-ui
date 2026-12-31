import { leerPersonalidadDelFormulario } from "@/lib/personalidad-bot";
import { leerReglasDelFormulario } from "@/lib/reglas-bot";
import { texto } from "@/lib/formulario";
import { DIAS_DEL_BOT, HABILIDAD_REQUERIDA, LIBERTADES_DEL_BOT, RUBROS_DEL_BOT } from "@/lib/bot-constantes";
import type { DatosClienteDelBot, FacturaDelBot, HorarioDelBot, PagoSugeridoDelBot, RubroDelBot, UbicacionDelBot } from "@/lib/panel";
import { FACTURAS_DEL_BOT, MAX_INFORMACION, METODOS_ONLINE_DEL_BOT, MAX_INSTRUCCIONES, MENSAJE_MAX_FOTOS, MENSAJE_TOPE_PEDIDOS, UBICACIONES_DEL_BOT, leerMaxFotos, leerTopePedidos } from "@/lib/bot-limites";

/**
 * Lo que comparten las acciones que guardan el bot (la del panel y la de la consola del operador): leer el formulario, validarlo y
 * armar el cuerpo del PUT. Reglas:
 * - Un día marcado «Cerrado» (o sin horas) no viaja en el horario: la API entiende "ausente" como cerrado.
 * - Las herramientas viajan como lista de nombres (`herramienta`); una no disponible pero prendida llega por un campo oculto y se conserva.
 * - El tope de pedidos por cliente es opcional en la API: si el formulario no lo manda, no viaja y se conserva el actual.
 * - El máximo de fotos por respuesta (`max_fotos`, 0 a 5) también es opcional: una API vieja no lo manda, el formulario no lo trae y entonces no viaja.
 * - Los datos que pide al cliente (`datos_cliente`) viajan completos sólo si el formulario los trae (`dc_factura`/`dc_ubicacion`); una API vieja no los manda y entonces no se envían.
 * - Las habilidades (`hab_<clave>_libertad` y `hab_<clave>_activa`) viajan completas sólo si el formulario las trae: una API vieja no manda `habilidades_disponibles` y entonces no se envían.
 * - El pago sugerido (`pago_medio`/`pago_metodo`, vacío = ninguno) viaja completo sólo si el formulario lo trae.
 */
export type EstadoBot = { error?: string; recargar?: boolean; guardado?: boolean; /** Dónde mostrar el error: `habilidades` lo pone dentro de esa tarjeta. */ campo?: "habilidades"; /** Adónde lleva el enlace del error (p. ej. la pantalla de Recordatorios). */ enlace?: string };

/** Solo para una API anterior al código `HABILIDADES` en sus 400: se reconoce por el texto. */
const ERROR_DE_HABILIDADES = /habilidad|condiciones comerciales|«cuotas»|las cuotas|lo que puede hacer/i;
/**
 * Un 400 de habilidades, cuando el cuerpo las llevaba, se muestra en su tarjeta. La API lo marca con
 * `codigo: "HABILIDADES"`; si trae otro código no es de habilidades; sin código (API anterior), decide el texto.
 */
export function campoDelError400(mensaje: string, enviadas: boolean, cuerpo?: unknown): EstadoBot["campo"] {
  if (!enviadas) return undefined;
  const codigo = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { codigo?: unknown }).codigo : undefined;
  if (typeof codigo === "string") return codigo === "HABILIDADES" ? "habilidades" : undefined;
  return ERROR_DE_HABILIDADES.test(mensaje) ? "habilidades" : undefined;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function armarCuerpoBot(formData: FormData): { error: string; campo?: "habilidades" } | { cuerpo: Record<string, unknown> } {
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
  const textoFotos = formData.get("max_fotos");
  let maxFotos: number | undefined;
  if (typeof textoFotos === "string") {
    const n = leerMaxFotos(textoFotos);
    if (n === null) return { error: MENSAJE_MAX_FOTOS };
    maxFotos = n;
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
  const habilidades = leerHabilidades(formData);
  if ("error" in habilidades) return habilidades;
  const reglas = leerReglasDelFormulario(formData);
  if ("error" in reglas) return reglas;
  const personalidad = leerPersonalidadDelFormulario(formData);
  if ("error" in personalidad) return personalidad;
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

  return { cuerpo: { activo: formData.get("activo") !== null, rubro, instrucciones, informacion, horario, herramientas, ...(reglas.valor ? { reglas: reglas.valor } : {}), ...(personalidad.valor ? { personalidad: personalidad.valor } : {}), ...(tope === undefined ? {} : { max_pedidos_24h: tope }), ...(maxFotos === undefined ? {} : { max_fotos: maxFotos }), ...(datosCliente ? { datos_cliente: datosCliente } : {}), ...(pagoSugerido ? { pago_sugerido: pagoSugerido } : {}), ...(habilidades.valor ? { habilidades: habilidades.valor } : {}) } };
}

type HabilidadesDelCuerpo = Record<string, { activa: boolean; libertad: string }>;

/** `undefined` si el formulario no trae habilidades (API vieja). La API vuelve a validar claves y libertades; acá sólo lo evidente. */
function leerHabilidades(formData: FormData): { error: string; campo: "habilidades" } | { valor: HabilidadesDelCuerpo | undefined } {
  const claves = [...new Set([...formData.keys()].map((k) => /^hab_([a-z][a-z_]*)_libertad$/.exec(k)?.[1]).filter((c): c is string => c !== undefined))];
  if (claves.length === 0) return { valor: undefined };
  const valor: HabilidadesDelCuerpo = {};
  for (const clave of claves) {
    const libertad = formData.get(`hab_${clave}_libertad`);
    if (typeof libertad !== "string" || !(LIBERTADES_DEL_BOT as readonly string[]).includes(libertad)) return { error: "Elegí una opción válida en lo que puede hacer el bot.", campo: "habilidades" };
    valor[clave] = { activa: formData.get(`hab_${clave}_activa`) !== null, libertad };
  }
  for (const [clave, requerida] of Object.entries(HABILIDAD_REQUERIDA)) {
    if (valor[clave]?.activa && !valor[requerida]?.activa) return { error: `Para usar ${clave === "cuotas" ? "las cuotas" : "el descuento especial"} primero activá «Condiciones comerciales».`, campo: "habilidades" };
  }
  if (valor.cuotas?.libertad === "HACE") return { error: "Las cuotas no pueden ir en «Lo hace»: las aprueba siempre una persona.", campo: "habilidades" };
  return { valor };
}

/** Texto cuando la API pide Recordatorios para el descuento especial (409 `REQUIERE_SEGUIMIENTO`). */
export const ERROR_REQUIERE_SEGUIMIENTO = "Para usar el descuento especial tenés que tener prendidos los Recordatorios.";
/** `true` si la API respondió 409 `REQUIERE_SEGUIMIENTO`. */
export function esRequiereSeguimiento(cuerpo: unknown): boolean {
  return typeof cuerpo === "object" && cuerpo !== null && (cuerpo as { codigo?: unknown }).codigo === "REQUIERE_SEGUIMIENTO";
}

/** El 400 de la API trae un `message` pensado para la persona: es el único cuerpo que se muestra. */
export function mensajeDe400(cuerpo: unknown): string {
  const m = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { message?: unknown }).message : undefined;
  const texto = Array.isArray(m) ? m.filter((x) => typeof x === "string").join(" ") : m;
  return typeof texto === "string" && texto ? texto : "No se pudo guardar: revisá los datos.";
}
