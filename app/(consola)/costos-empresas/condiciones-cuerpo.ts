import { FUNCIONES_IA, type FuncionIa } from "@/lib/costos-operador";

/**
 * El cuerpo del PUT de condiciones y a qué campo del formulario le toca cada error. Sin `"use server"`: lo usan la acción (servidor) y
 * la prueba. Los 400 y 409 de la API se muestran JUNTO al campo que los causó, no en una nota general.
 */

export type CampoCondiciones =
  | "origen" | "control" | "cupo_respuestas" | "precio_extra" | "moneda_extra" | "permite_extra" | "tope_extra_holding" | "funciones" | "si_clave_falla" | "techo_inferencia_usd";

export type CuerpoCondiciones = {
  origen: "ERP" | "MANUAL";
  control: "REGISTROS" | "LIBRO";
  si_clave_falla: "DERIVAR" | "EXTRA_NOVASIS";
  techo_inferencia_usd: string | null;
  cupo_respuestas?: number | null;
  precio_extra?: string | null;
  moneda_extra?: string | null;
  permite_extra?: boolean;
  tope_extra_holding?: number | null;
  funciones?: FuncionIa[];
};

const DECIMAL4 = /^\d{1,14}(\.\d{1,4})?$/;

/** «0,05» y «1.250,50» (es-PY) o «0.05» (punto decimal). Devuelve el texto decimal de la API. */
export function decimalDeEntrada(v: string): string {
  const t = v.trim();
  return t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
}

const texto = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

function entero(v: string): number | null | "mal" {
  if (v === "") return null;
  return /^\d{1,10}$/.test(v) && Number(v) <= 2_147_483_647 ? Number(v) : "mal";
}

export function armarCondiciones(f: FormData): { cuerpo: CuerpoCondiciones } | { error: string; campo: CampoCondiciones } {
  const origen = texto(f, "origen");
  if (origen !== "ERP" && origen !== "MANUAL") return { error: "Elegí de dónde salen las condiciones del plan.", campo: "origen" };
  const control = texto(f, "control");
  if (control !== "REGISTROS" && control !== "LIBRO") return { error: "Elegí cómo se controla el gasto.", campo: "control" };
  const siFalla = texto(f, "si_clave_falla");
  if (siFalla !== "DERIVAR" && siFalla !== "EXTRA_NOVASIS") return { error: "Elegí qué pasa si la clave propia falla.", campo: "si_clave_falla" };
  const techoCrudo = decimalDeEntrada(texto(f, "techo_inferencia_usd"));
  if (techoCrudo !== "" && (!DECIMAL4.test(techoCrudo) || Number(techoCrudo) > 999_999.9999)) {
    return { error: "El techo interno va en dólares, de 0 a 999999,9999, con hasta 4 decimales. Vacío o 0 es sin techo.", campo: "techo_inferencia_usd" };
  }
  const cuerpo: CuerpoCondiciones = { origen, control, si_clave_falla: siFalla, techo_inferencia_usd: techoCrudo === "" ? null : techoCrudo };
  // Con origen ERP el plan lo informa Novasis: no se manda nada a mano (la API lo rechazaría con 400).
  if (origen === "ERP") return { cuerpo };

  const cupo = entero(texto(f, "cupo_respuestas"));
  if (cupo === "mal") return { error: "El cupo es un número entero, de 0 en adelante. Vacío es sin dato.", campo: "cupo_respuestas" };
  const tope = entero(texto(f, "tope_extra_holding"));
  if (tope === "mal") return { error: "El máximo de respuestas extra es un número entero, de 0 en adelante. Vacío es sin dato.", campo: "tope_extra_holding" };
  const precio = decimalDeEntrada(texto(f, "precio_extra"));
  const moneda = texto(f, "moneda_extra").toUpperCase();
  if (precio !== "" && (!DECIMAL4.test(precio) || Number(precio) <= 0)) return { error: "El precio de la respuesta extra tiene que ser mayor a 0, con hasta 4 decimales.", campo: "precio_extra" };
  if (moneda !== "" && !/^[A-Z]{3}$/.test(moneda)) return { error: "La moneda va en tres letras (por ejemplo PYG o USD).", campo: "moneda_extra" };
  if ((precio === "") !== (moneda === "")) {
    return precio === ""
      ? { error: "Pusiste la moneda pero no el precio: cargá los dos o dejá los dos vacíos.", campo: "precio_extra" }
      : { error: "El precio va con su moneda: cargá los dos o dejá los dos vacíos.", campo: "moneda_extra" };
  }
  const funciones = f.getAll("funciones").filter((x): x is FuncionIa => typeof x === "string" && (FUNCIONES_IA as readonly string[]).includes(x));
  return {
    cuerpo: {
      ...cuerpo,
      cupo_respuestas: cupo,
      precio_extra: precio === "" ? null : precio,
      moneda_extra: moneda === "" ? null : moneda,
      permite_extra: f.get("permite_extra") === "on",
      tope_extra_holding: tope,
      funciones: [...new Set(funciones)],
    },
  };
}

const POR_PREFIJO: CampoCondiciones[] = ["cupo_respuestas", "precio_extra", "moneda_extra", "tope_extra_holding", "techo_inferencia_usd", "si_clave_falla", "origen", "control", "funciones", "permite_extra"];

/** A qué campo le toca un mensaje de la API (los de validación empiezan con el nombre del campo; los de negocio, con su regla). */
export function campoDelError(mensaje: string): CampoCondiciones | undefined {
  const m = mensaje.trim().toLowerCase();
  const directo = POR_PREFIJO.find((c) => m.startsWith(c));
  if (directo) return directo;
  if (m.includes("origen erp")) return "origen";
  if (m.includes("clave propia") || m.includes("libro de costos")) return "control";
  if (m.includes("precio")) return "precio_extra";
  if (m.includes("moneda")) return "moneda_extra";
  if (m.includes("techo")) return "techo_inferencia_usd";
  if (m.includes("funciones")) return "funciones";
  return undefined;
}

export const EXPLICACION_CLAVE_PROPIA =
  "No se puede pasar a «Solo registros»: la empresa tiene una clave propia de IA guardada y con clave propia el control tiene que ser el libro. Pedile que la borre desde su pantalla de Costos y volvé a intentar.";
