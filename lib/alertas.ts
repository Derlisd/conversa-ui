/**
 * Las alertas de la pantalla "Hoy": función pura, sin fetch. Recibe las filas
 * del tablero (`GET /operador/tablero`) y devuelve lo que necesita que alguien
 * haga algo, lo más grave primero.
 *
 * Tres clases, todas accionables (R9: sin silenciar; el anti-objetivo de fatiga
 * se cubre con tener pocas clases y que cada una tenga un botón):
 *   - `techo`:    80% del techo mensual -> media; 100% -> alta (R10).
 *   - `entregas`: una o más entregas RENDIDAS **sin resolver** (de cualquier antigüedad) -> alta.
 *     La alerta dura lo que dura el problema: `RENDIDA` ya significa "nadie la reintentó" (reintentar la
 *     devuelve a PENDIENTE), así que no vence a las 24 h. Las "nuevas hoy" sólo se cuentan en el detalle.
 *   - `canal`:    un canal con mensajes FALLIDOS en las últimas 24 h -> alta.
 *
 * NO hay alerta de "token por vencer" (R2): §9.10 del diseño dice que el
 * vencimiento no se guarda ni se calcula, y construirla sería inventar una
 * fecha. El mockup la muestra; la consola no.
 *
 * **`techo_mensual` `null` o `0` significan ILIMITADO** (`src/tenants/techo.ts`
 * de la API, `esIlimitado`). Leer el 0 al revés ("cero permitidos") pintaría de
 * rojo a toda empresa sin techo: fatiga de alertas instantánea (§5). Por eso la
 * comparación se corta ANTES de dividir: no hay denominador que pueda dar
 * `Infinity` o `NaN`.
 */

export type FilaTablero = {
  id: string;
  nombre: string;
  slug: string;
  ruc: string | null;
  estado: "ACTIVO" | "SUSPENDIDO";
  /** ISO 8601, tal como viaja por JSON. */
  creado_en: string;
  /** `null` o `0`: ilimitado. El endpoint no calcula ningún porcentaje. */
  techo_mensual: number | null;
  canales: { id: string; tipo: string; proveedor: string; fallando: boolean }[];
  /** SALIENTES del período, **fallados incluidos** (es la cifra que se compara con el techo). */
  mensajes_enviados: number;
  /** Subconjunto de `mensajes_enviados`. No se resta. */
  mensajes_fallados: number;
  /** Las que se rindieron en las últimas 24 h ("nuevas hoy"), sin importar `desde`/`hasta`. NO decide la alerta. */
  entregas_rendidas: number;
  /** RENDIDAS de cualquier antigüedad: nadie las reintentó. Es la cifra que decide la alerta y no vence. */
  entregas_rendidas_sin_resolver: number;
};

export type Alerta = {
  clase: "techo" | "entregas" | "canal";
  severidad: "media" | "alta";
  titulo: string;
  detalle: string;
  accion: { texto: string; href: string };
  /** Agregado al contrato del brief: el encabezado cuenta empresas, no alertas. */
  empresaId: string;
};

const UMBRAL_MEDIA = 80;
const UMBRAL_ALTA = 100;

const NOMBRE_TIPO: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", WEBHOOK: "Webhook" };
export const nombreDeTipo = (tipo: string): string => NOMBRE_TIPO[tipo] ?? tipo;

const entero = (n: number) => new Intl.NumberFormat("es-PY").format(n);

/**
 * Porcentaje ENTERO hacia abajo, o `null` si no hay techo. Hacia abajo a
 * propósito: el 79,9% no puede mostrarse como "80%" ni el 99,6% como "100%".
 */
export function porcentajeDeTecho(enviados: number, techo: number | null): number | null {
  // `null` o `0`: ilimitado (`esIlimitado` de la API). Se corta ANTES de dividir.
  if (techo === null || techo === 0) return null;
  return Math.floor((enviados * 100) / techo);
}

/**
 * LA ÚNICA fuente de los umbrales de techo (R10). Tanto la alerta como la
 * barra de la tabla preguntan acá, así que no pueden discrepar; un test lo
 * recorre de 0 a 150%.
 */
export function nivelDeTecho(pct: number): "alta" | "media" | null {
  if (pct >= UMBRAL_ALTA) return "alta";
  if (pct >= UMBRAL_MEDIA) return "media";
  return null;
}

export function calcularAlertas(filas: FilaTablero[]): Alerta[] {
  const alertas: Alerta[] = [];

  for (const f of filas) {
    const pct = porcentajeDeTecho(f.mensajes_enviados, f.techo_mensual);
    const nivel = pct === null ? null : nivelDeTecho(pct);
    if (pct !== null && nivel !== null) {
      alertas.push({
        clase: "techo",
        severidad: nivel,
        titulo:
          nivel === "alta"
            ? `${f.nombre} llegó al ${pct}% de su techo mensual`
            : `${f.nombre} consumió el ${pct}% de su techo mensual`,
        detalle: `${entero(f.mensajes_enviados)} de ${entero(f.techo_mensual as number)} mensajes este mes.`,
        accion: { texto: "Ampliar techo", href: `/consumo?empresa=${f.id}` },
        empresaId: f.id,
      });
    }

    if (f.entregas_rendidas_sin_resolver > 0) {
      const sin = f.entregas_rendidas_sin_resolver;
      const hoy = f.entregas_rendidas;
      const cifraSin = sin === 1 ? "1 entrega sin resolver" : `${entero(sin)} entregas sin resolver`;
      const cifraHoy = hoy === 0 ? "ninguna nueva hoy" : hoy === 1 ? "1 se rindió hoy" : `${entero(hoy)} se rindieron hoy`;
      alertas.push({
        clase: "entregas",
        severidad: "alta",
        titulo: `Los avisos a ${f.nombre} no están llegando`,
        detalle: `${cifraSin}, ${cifraHoy}. Ya agotaron los reintentos.`,
        accion: { texto: "Ver entregas", href: `/empresas/${f.id}/entregas` },
        empresaId: f.id,
      });
    }

    const rotos = f.canales.filter((c) => c.fallando);
    if (rotos.length > 0) {
      const nombres = [...new Set(rotos.map((c) => nombreDeTipo(c.tipo)))].join(", ");
      alertas.push({
        clase: "canal",
        severidad: "alta",
        titulo: rotos.length === 1 ? `Un canal de ${f.nombre} está fallando` : `${rotos.length} canales de ${f.nombre} están fallando`,
        detalle: `Mensajes fallidos en las últimas 24 horas por ${nombres}.`,
        accion: { texto: "Ver canales", href: `/empresas/${f.id}/canales` },
        empresaId: f.id,
      });
    }
  }

  // `sort` es estable: dentro de cada severidad queda el orden del tablero (por nombre).
  return alertas.sort((a, b) => Number(b.severidad === "alta") - Number(a.severidad === "alta"));
}
