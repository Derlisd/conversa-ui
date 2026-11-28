/**
 * Formato de cifras y fechas de la consola. Todo con la zona de Paraguay, no la
 * del servidor: el operador ve "hoy" donde vive, aunque el proceso corra en UTC.
 */
const ZONA = "America/Asuncion";

/** `1240` -> `1.240` (separador de miles de es-PY). */
export function formatearNumero(n: number): string {
  return new Intl.NumberFormat("es-PY").format(n);
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function partes(fecha: Date) {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA,
    year: "numeric",
    month: "numeric",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const g = (tipo: string) => p.find((x) => x.type === tipo)?.value ?? "";
  return { dia: g("day"), mes: Number(g("month")), anio: g("year"), hora: g("hour"), minuto: g("minute") };
}

/** `2026-08-02T…` -> `02 ago 2026`. Un valor que no es fecha da "—", nunca "Invalid Date". */
export function formatearFecha(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const { dia, mes, anio } = partes(d);
  return `${dia} ${MESES[mes - 1]} ${anio}`;
}

/** `14:02` */
export function formatearHora(fecha: Date): string {
  const { hora, minuto } = partes(fecha);
  return `${hora}:${minuto}`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** `lunes 19 de octubre` */
export function formatearDiaLargo(fecha: Date): string {
  const { dia, mes } = partes(fecha);
  const diaSemana = new Date(fecha.toLocaleString("en-US", { timeZone: ZONA })).getDay();
  return `${DIAS[diaSemana]} ${Number(dia)} de ${MESES_LARGOS[mes - 1]}`;
}

const PALABRAS = ["Ninguna", "Una", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];
/** `2` -> `Dos`, `34` -> `34` (como el mockup: "Seis empresas… Dos necesitan…"). */
export function cantidadEnPalabras(n: number): string {
  return Number.isInteger(n) && n >= 0 && n < PALABRAS.length ? PALABRAS[n] : formatearNumero(n);
}

/**
 * Ruling P2-I: la cifra del techo se mide por MES CALENDARIO (en la zona de
 * Paraguay), no por 30 días móviles: la pantalla dice "techo mensual" y tiene
 * que medir eso. Al cruzar de mes, una ventana móvil mezcla dos meses contra la
 * cuota de uno (falsas alarmas el día 1, alarmas perdidas el 2).
 * Devuelve el instante (UTC) de las 00:00 del día 1 en Asunción.
 */
export function inicioDeMes(ahora: Date): Date {
  const { anio, mes } = partes(ahora);
  const nominal = Date.UTC(Number(anio), mes - 1, 1);
  // Cuánto se adelanta la hora local de Asunción respecto de UTC en ese instante.
  const local = partes(new Date(nominal));
  const comoUtc = Date.UTC(Number(local.anio), local.mes - 1, Number(local.dia), Number(local.hora), Number(local.minuto));
  return new Date(nominal - (comoUtc - nominal));
}

/** El encabezado de "Hoy": cuántas empresas hay y cuántas (empresas, no alertas) necesitan algo. */
export function resumenDeHoy(empresas: number, conAlerta: number): string {
  if (empresas === 0) return "Todavía no hay ninguna empresa dada de alta.";
  const total = empresas === 1 ? "Una empresa conectada." : `${cantidadEnPalabras(empresas)} empresas conectadas.`;
  if (conAlerta === 0) return `${total} Ninguna necesita que hagas algo.`;
  if (conAlerta === 1) return `${total} Una necesita que hagas algo.`;
  return `${total} ${cantidadEnPalabras(conAlerta)} necesitan que hagas algo.`;
}
