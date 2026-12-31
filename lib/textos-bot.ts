import { DIAS_DEL_BOT } from "./bot-constantes";
import type { BotDelPanel, DatoDelNegocio, FuncionDelBot, PlantillaDelBot } from "./panel";

export type Trato = "vos" | "tú" | "usted";
export const TRATOS: readonly Trato[] = ["vos", "tú", "usted"];

const DIA: Record<(typeof DIAS_DEL_BOT)[number], string> = { lun: "lunes", mar: "martes", mie: "miércoles", jue: "jueves", vie: "viernes", sab: "sábado", dom: "domingo" };

/** «Lunes a viernes de 08:00 a 17:00; sábado de 08:00 a 12:00». Vacío si no hay días cargados. */
export function horarioEnPalabras(horario: BotDelPanel["horario"]): string {
  const tramos: { desde: string; hasta: string; horas: string }[] = [];
  let anterior = "";
  for (const d of DIAS_DEL_BOT) {
    const horas = (horario[d] ?? []).map((r) => `de ${r.desde} a ${r.hasta}`).join(" y ");
    if (horas && horas === anterior) tramos[tramos.length - 1].hasta = DIA[d];
    else if (horas) tramos.push({ desde: DIA[d], hasta: DIA[d], horas });
    anterior = horas;
  }
  const texto = tramos.map((t) => `${t.desde === t.hasta ? t.desde : `${t.desde} a ${t.hasta}`} ${t.horas}`).join("; ");
  return texto && texto[0].toUpperCase() + texto.slice(1);
}

const HUECO = /:\s*(?:…|\.{3})\s*$/;
const esDe = (linea: string, etiqueta: string) => linea.trim().toLowerCase().startsWith(`${etiqueta.toLowerCase()}:`);

/** Los datos que se piden para las funciones elegidas. */
export const datosQueAplican = (plantilla: PlantillaDelBot, elegidas: string[]): DatoDelNegocio[] =>
  (plantilla.datos ?? []).filter((d) => d.funciones.length === 0 || d.funciones.some((f) => elegidas.includes(f)));

/** Lo que ya se sabe de cada dato: primero lo escrito en la información; si no, lo que sale de la tienda y del horario. */
export function datosConocidos(datos: DatoDelNegocio[], informacion: string, conocido: Partial<Record<NonNullable<DatoDelNegocio["fuente"]>, string>>): Record<string, string> {
  const lineas = informacion.split("\n").filter((l) => !HUECO.test(l));
  return Object.fromEntries(
    datos.map((d) => {
      const linea = lineas.find((l) => esDe(l, d.etiqueta));
      return [d.clave, linea ? linea.slice(linea.indexOf(":") + 1).trim() : ((d.fuente && conocido[d.fuente]) || "")];
    }),
  );
}

/** Pone cada dato completado en su renglón («Etiqueta: valor»): actualiza el que ya está, agrega el que falta y no toca lo demás. */
export function armarInformacion(actual: string, datos: DatoDelNegocio[], valores: Record<string, string>): string {
  const lineas = actual.split("\n").filter((l) => !HUECO.test(l));
  for (const d of datos) {
    const valor = (valores[d.clave] ?? "").trim();
    if (!valor) continue;
    const i = lineas.findIndex((l) => esDe(l, d.etiqueta));
    if (i >= 0) lineas[i] = `${d.etiqueta}: ${valor}`;
    else lineas.push(`${d.etiqueta}: ${valor}`);
  }
  return lineas.join("\n").trim();
}

/** `trato: null`: se elige en «Personalidad» y no se repite en el texto. */
export function armarInstrucciones(plantilla: PlantillaDelBot, elegidas: string[], trato: Trato | null): string {
  return [trato && `Tratá siempre al cliente de ${trato}.`, plantilla.base, ...funcionesElegidas(plantilla, elegidas).map((f) => f.instrucciones)].filter(Boolean).join("\n");
}

export const funcionesElegidas = (plantilla: PlantillaDelBot, elegidas: string[]): FuncionDelBot[] => (plantilla.funciones ?? []).filter((f) => elegidas.includes(f.clave));

export const tratoDe = (instrucciones: string): Trato => (/de usted(?!\p{L})/iu.test(instrucciones) ? "usted" : /de tú(?!\p{L})/iu.test(instrucciones) ? "tú" : "vos");
