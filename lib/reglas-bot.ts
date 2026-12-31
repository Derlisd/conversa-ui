/** Reglas propias de la empresa: «Cuando el cliente… el bot…». Mismos topes que la API. */
export type ReglaDelBot = { cuando: string; accion: "RESPONDER" | "PERSONA"; texto: string; preguntar: string; equipo: string | null; activa: boolean };
export type ReglaSugerida = Omit<ReglaDelBot, "activa">;
export type EquiposParaReglas = { ruteo: boolean; equipos: { clave: string; nombre: string }[] };

export const MAX_REGLAS = 20;
export const MAX_CUANDO = 200;
export const MAX_TEXTO_REGLA = 500;
export const MAX_PREGUNTAR = 200;

export const REGLA_NUEVA: ReglaDelBot = { cuando: "", accion: "RESPONDER", texto: "", preguntar: "", equipo: null, activa: true };

/** Una recién agregada que quedó sin tocar no se guarda ni da error. */
const enBlanco = (r: ReglaDelBot) => !r.cuando.trim() && !r.texto.trim() && !r.preguntar.trim();

/** Lee el campo oculto `reglas`; `undefined` si el formulario no lo trae (API vieja). */
export function leerReglasDelFormulario(formData: FormData): { error: string } | { valor: ReglaDelBot[] | undefined } {
  const crudo = formData.get("reglas");
  if (typeof crudo !== "string") return { valor: undefined };
  let lista: ReglaDelBot[];
  try {
    lista = JSON.parse(crudo) as ReglaDelBot[];
    if (!Array.isArray(lista)) throw new Error();
  } catch {
    return { error: "No pudimos leer las reglas. Recargá la página y probá de nuevo." };
  }
  for (const [i, r] of lista.entries()) {
    if (enBlanco(r)) continue;
    if (!r.cuando.trim()) return { error: `Regla ${i + 1}: completá cuándo se aplica.` };
    if (r.accion === "RESPONDER" && !r.texto.trim()) return { error: `Regla ${i + 1}: escribí qué tiene que hacer el bot.` };
  }
  return { valor: lista.filter((r) => !enBlanco(r)) };
}

/** Las sugeridas del rubro que la empresa todavía no agregó. Un equipo que no existe en la empresa queda sin elegir. */
export function sugeridasQueFaltan(sugeridas: ReglaSugerida[], reglas: ReglaDelBot[], equipos: EquiposParaReglas): ReglaDelBot[] {
  const puestas = new Set(reglas.map((r) => r.cuando.trim().toLowerCase()));
  const claves = new Set(equipos.equipos.map((e) => e.clave));
  return sugeridas.filter((s) => !puestas.has(s.cuando.toLowerCase())).map((s) => ({ ...s, equipo: s.equipo && claves.has(s.equipo) ? s.equipo : null, activa: true }));
}
