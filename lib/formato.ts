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
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const g = (tipo: string) => p.find((x) => x.type === tipo)?.value ?? "";
  return { dia: g("day"), mes: Number(g("month")), anio: g("year"), hora: g("hour"), minuto: g("minute"), segundo: g("second") };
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

/** `14:02:09`: las entregas se miden en segundos. */
export function formatearHoraConSegundos(fecha: Date): string {
  const { hora, minuto, segundo } = partes(fecha);
  return `${hora}:${minuto}:${segundo}`;
}

/**
 * Una duración, corta y sin ambigüedad: `0,4 s`, `31 s`, `2 min 05 s`, `3 h 04 min`, `2 d 3 h`.
 * Coma decimal (es-PY). Un valor que no es un tiempo (negativo, NaN, infinito) da "—", nunca "NaN s".
 */
export function formatearDuracion(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const segundos = ms / 1000;
  if (segundos < 10) {
    const decimal = segundos.toFixed(1);
    return `${decimal.endsWith(".0") ? decimal.slice(0, -2) : decimal.replace(".", ",")} s`;
  }
  const s = Math.round(segundos);
  if (s < 60) return `${s} s`;
  const dos = (n: number) => String(n).padStart(2, "0");
  if (s < 3600) return `${Math.floor(s / 60)} min ${dos(s % 60)} s`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ${dos(Math.floor((s % 3600) / 60))} min`;
  return `${Math.floor(s / 86_400)} d ${Math.floor((s % 86_400) / 3600)} h`;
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
 *
 * **COPIA DELIBERADA** de `inicioDeMes` en `src/panel/inicio-de-mes.ts` del repo de la API (`conversa`).
 * Son dos repos y no hay fuente compartida (deuda 28 en `docs/deuda-diferida.md` de la API). Qué se rompe si se
 * desvían: el panel de la empresa (que calcula la API) y la pantalla de consumo del operador (que calcula esta
 * copia) mostrarían distinto consumo para el mismo mes. Quien cambie el criterio ACÁ tiene que ir a la API y
 * cambiarlo allá, y al revés. Los tests de `formato.test.ts` fijan el borde al milisegundo y el cruce de año, igual
 * que `inicio-de-mes.spec.ts` de la API: si se toca una copia, la otra y sus dos tests van juntos.
 */
export function inicioDeMes(ahora: Date): Date {
  const { anio, mes } = partes(ahora);
  const nominal = Date.UTC(Number(anio), mes - 1, 1);
  // Cuánto se adelanta la hora local de Asunción respecto de UTC en ese instante.
  const local = partes(new Date(nominal));
  const comoUtc = Date.UTC(Number(local.anio), local.mes - 1, Number(local.dia), Number(local.hora), Number(local.minuto));
  return new Date(nominal - (comoUtc - nominal));
}

/**
 * El instante (UTC) de las 00:00 en Asunción de un día `AAAA-MM-DD` (lo que entrega un `<input type="date">`), o `null` si no es
 * una fecha real. Mismo cálculo que `inicioDeMes`, para cualquier día.
 */
export function inicioDeDia(fecha: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!m) return null;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const nominal = Date.UTC(anio, mes - 1, dia);
  const real = new Date(nominal);
  if (real.getUTCFullYear() !== anio || real.getUTCMonth() !== mes - 1 || real.getUTCDate() !== dia) return null;
  const local = partes(real);
  const comoUtc = Date.UTC(Number(local.anio), local.mes - 1, Number(local.dia), Number(local.hora), Number(local.minuto));
  return new Date(nominal - (comoUtc - nominal));
}

/** El último milisegundo de ese día en Asunción (para un `hasta` inclusivo), o `null` si no es una fecha real. */
export function finDeDia(fecha: string): Date | null {
  const inicio = inicioDeDia(fecha);
  if (!inicio) return null;
  // 25 h después cae siempre dentro del día siguiente, haya o no cambio de hora: se normaliza a su 00:00.
  const siguiente = new Date(inicio.getTime() + 25 * 3600_000);
  const sig = inicioDeDia(`${siguiente.toLocaleDateString("en-CA", { timeZone: ZONA })}`);
  return sig ? new Date(sig.getTime() - 1) : null;
}

export type PeriodoDeConsumo = "actual" | "anterior";

/**
 * El rango del selector de período de "Consumo", siempre MES CALENDARIO de Asunción (P2-I), con la misma
 * `inicioDeMes` que usa "Hoy": no hay otra definición de "mes" que la pantalla pueda contradecir.
 * `actual` va del día 1 hasta `ahora`; `anterior`, del día 1 del mes pasado hasta el último milisegundo
 * antes del día 1 de este (inclusive: el `lte` de la API lo cuenta).
 */
export function rangoDePeriodo(cual: PeriodoDeConsumo, ahora: Date): { desde: Date; hasta: Date } {
  const esteMes = inicioDeMes(ahora);
  if (cual === "actual") return { desde: esteMes, hasta: ahora };
  const hasta = new Date(esteMes.getTime() - 1);
  return { desde: inicioDeMes(hasta), hasta };
}

/**
 * El encabezado de "Hoy": cuántas empresas hay y cuántas (empresas, no alertas) necesitan algo. `servicioConAlerta`: hay
 * una alerta que no es de ninguna empresa (la sonda). `completo` false: la lista está paginada y sólo se conocen las de la página. No cuenta como empresa, pero el texto no puede afirmar que nada
 * necesita atención con una alerta urgente justo debajo.
 */
export function resumenDeHoy(empresas: number, conAlerta: number, servicioConAlerta = false, completo = true): string {
  if (empresas === 0) return "Todavía no hay ninguna empresa dada de alta.";
  const total = empresas === 1 ? "Una empresa conectada." : `${cantidadEnPalabras(empresas)} empresas conectadas.`;
  const servicio = servicioConAlerta ? " El servicio también necesita que hagas algo." : "";
  // Con la lista paginada sólo se conocen las alertas de la página (las empresas con alertas vienen primero): no se afirma de las demás.
  if (!completo) {
    if (conAlerta === 0) return `${total} Ninguna de las primeras necesita que hagas algo.${servicio}`;
    return `${total} ${conAlerta === 1 ? "Una" : cantidadEnPalabras(conAlerta)} de las primeras ${conAlerta === 1 ? "necesita" : "necesitan"} que hagas algo.${servicio}`;
  }
  if (conAlerta === 0) return servicioConAlerta ? `${total} Ninguna empresa necesita que hagas algo, pero el servicio sí.` : `${total} Ninguna necesita que hagas algo.`;
  if (conAlerta === 1) return `${total} Una necesita que hagas algo.${servicio}`;
  return `${total} ${cantidadEnPalabras(conAlerta)} necesitan que hagas algo.${servicio}`;
}
