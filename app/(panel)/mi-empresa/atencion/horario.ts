import { DIAS_DEL_BOT } from "@/lib/bot-constantes";

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export type Horario = Record<string, { desde: string; hasta: string }[]>;

/**
 * El horario de la persona desde el formulario. «Usar el horario de la empresa» = `{}` (hereda). Si no hereda, cada día abierto lleva
 * sus tramos (`<dia>_desde`/`<dia>_hasta`), un día «cerrado» no viaja, y tiene que quedar al menos un día abierto (si no, sería heredar).
 */
export function armarHorario(formData: FormData): { error: string } | { horario: Horario } {
  if (formData.get("hereda") !== null) return { horario: {} };
  const horario: Horario = {};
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
      if (desde >= hasta) return { error: "En cada día, la hora de entrada tiene que ser anterior a la de salida." };
      rangos.push({ desde, hasta });
    }
    if (rangos.length) horario[dia] = rangos;
  }
  if (Object.keys(horario).length === 0) return { error: "Dejá al menos un día abierto, o elegí usar el horario de la empresa." };
  return { horario };
}
