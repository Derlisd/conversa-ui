/**
 * La guía de venta del bot (`/panel/bot/guia`): tipos del contrato, textos y reglas del formulario. Puro: lo usan el servidor y el navegador.
 */
export const PRIORIDADES = ["RELEVANCIA", "MAS_VENDIDO", "OFERTA", "MAS_STOCK", "DESTACADO"] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export type EstadoGuia = "LISTA" | "SUGIRIENDO" | "SIN_TIENDA" | "SIN_PRESUPUESTO" | "NO_DISPONIBLE";
export type AjustesGuia = { max_opciones: number; preguntar_antes: boolean; max_preguntas: number };
export type TextosGuia = { preguntas: string[]; consejo: string | null };

export type Guia = TextosGuia & {
  /** `general` o el id de la categoría. */
  clave: string;
  nombre: string;
  cantidad: number | null;
  priorizar: Prioridad;
  activa: boolean;
  origen: "IA" | "PERSONA" | null;
  /** Borrador de la IA: el bot no lo usa hasta que alguien lo acepte. */
  sugerida: TextosGuia | null;
  actualizada_en: string | null;
};

export type GuiaDeVenta = { activa: boolean; estado: EstadoGuia; ajustes: AjustesGuia; general: Guia; categorias: Guia[] };

export const MAX_PREGUNTAS = 3;
export const LARGO_PREGUNTA = 120;
export const LARGO_CONSEJO = 300;
export const CLAVE_GENERAL = "general";

export const PRIORIDAD: Record<Prioridad, { nombre: string; explicacion: string }> = {
  RELEVANCIA: { nombre: "Lo que mejor coincide", explicacion: "Muestra primero lo que más se parece a lo que pidió el cliente." },
  MAS_VENDIDO: { nombre: "Lo más vendido", explicacion: "Entre lo que encaja, muestra primero lo que más se vendió en los últimos 90 días." },
  OFERTA: { nombre: "Lo que está en oferta", explicacion: "Entre lo que encaja, muestra primero lo que está en oferta." },
  MAS_STOCK: { nombre: "Lo que tiene más stock", explicacion: "Entre lo que encaja, muestra primero lo que más unidades tiene disponibles." },
  DESTACADO: { nombre: "Lo destacado", explicacion: "Entre lo que encaja, muestra primero lo que marcaste como destacado en tu tienda." },
};

export const sinConfigurar = (g: Guia) => !g.activa && g.origen === null;

export type FiltroGuia = "todas" | "encendidas" | "apagadas" | "sin_configurar" | "borrador";
export const FILTROS: { valor: FiltroGuia; nombre: string; pasa(g: Guia): boolean }[] = [
  { valor: "todas", nombre: "Todas", pasa: () => true },
  { valor: "encendidas", nombre: "Encendidas", pasa: (g) => g.activa },
  { valor: "apagadas", nombre: "Apagadas", pasa: (g) => !g.activa && !sinConfigurar(g) },
  { valor: "sin_configurar", nombre: "Sin configurar", pasa: sinConfigurar },
  { valor: "borrador", nombre: "Con borrador para revisar", pasa: (g) => g.sugerida !== null },
];

/** Para buscar sin que importen mayúsculas ni acentos. */
export const plano = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export type CambioGuia = TextosGuia & { priorizar: Prioridad };
export type ErroresGuia = { preguntas?: Record<number, string>; priorizar?: string; consejo?: string; general?: string };

/** Sin las preguntas vacías ni espacios de más. */
export const limpiarCambio = (c: CambioGuia): CambioGuia => ({
  preguntas: c.preguntas.map((p) => p.trim()).filter(Boolean),
  priorizar: c.priorizar,
  consejo: c.consejo?.trim() || null,
});

export function validarCambio(c: CambioGuia): ErroresGuia | null {
  const e: ErroresGuia = {};
  if (c.preguntas.length > MAX_PREGUNTAS) e.general = `Se pueden cargar hasta ${MAX_PREGUNTAS} preguntas.`;
  c.preguntas.forEach((p, i) => {
    if (p.trim().length > LARGO_PREGUNTA) (e.preguntas ??= {})[i] = `La pregunta puede tener hasta ${LARGO_PREGUNTA} caracteres.`;
  });
  if ((c.consejo?.trim().length ?? 0) > LARGO_CONSEJO) e.consejo = `El consejo puede tener hasta ${LARGO_CONSEJO} caracteres.`;
  if (!PRIORIDADES.includes(c.priorizar)) e.priorizar = "Elegí qué ofrecer primero.";
  return Object.keys(e).length ? e : null;
}

export const ajustesValidos = (a: AjustesGuia) =>
  Number.isInteger(a.max_opciones) && a.max_opciones >= 1 && a.max_opciones <= 5 && typeof a.preguntar_antes === "boolean" && Number.isInteger(a.max_preguntas) && a.max_preguntas >= 1 && a.max_preguntas <= 3;

/** El `campo` de un 400 de la API (`preguntas`, `preguntas.1`, `preguntas[1]`, `consejo`…) puesto donde se ve. */
export function errorDeCampo(campo: string | undefined, mensaje: string): ErroresGuia {
  if (campo?.startsWith("preguntas")) {
    const i = /\d+/.exec(campo)?.[0];
    return i === undefined ? { general: mensaje } : { preguntas: { [Number(i)]: mensaje } };
  }
  if (campo === "consejo") return { consejo: mensaje };
  if (campo === "priorizar") return { priorizar: mensaje };
  return { general: mensaje };
}
