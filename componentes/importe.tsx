import type { ImporteApi } from "@/lib/costos";

/**
 * **El único lugar que da formato al dinero** de la pantalla de costos. Reglas (sin dato no es cero):
 *   - `importe: null`            → «Sin dato»
 *   - parcial (hay `sin_dato`)   → «US$ 1,20 + 3 sin dato»
 *   - cero conocido              → «Sin costo»
 *   - evento incluido en el plan → «Incluido en tu plan»
 * Las cifras se redondean sobre el texto decimal de la API (BigInt), nunca pasando por `number`.
 */

const SIMBOLO: Record<string, string> = { USD: "US$", PYG: "Gs." };
const simbolo = (moneda: string) => SIMBOLO[moneda] ?? moneda;

const agrupar = (entero: string) => entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Redondea `entero.fraccion` (texto decimal sin signo) a `dec` decimales, mitad hacia arriba. */
function redondear(entero: string, fraccion: string, dec: number): { entero: string; fraccion: string } {
  const f = fraccion.padEnd(dec + 1, "0");
  const n = BigInt(entero + f.slice(0, dec)) + (Number(f[dec] ?? "0") >= 5 ? BigInt(1) : BigInt(0));
  const s = n.toString().padStart(dec + 1, "0");
  return { entero: s.slice(0, s.length - dec), fraccion: s.slice(s.length - dec) };
}

const esCero = (valor: string) => /^[+-]?0*(\.0*)?$/.test(valor.trim());

/** `signo` y cifra de un importe distinto de cero; `menor` si no llega a la unidad mínima (Gs. 1 o US$ 0,0001, en valor absoluto). */
function cifra(valor: string, moneda: string): { texto: string; menor: boolean } {
  const limpio = valor.trim().replace(/^\+/, "");
  const signo = limpio.startsWith("-") ? "-" : "";
  const [e, f = ""] = limpio.replace(/^-/, "").split(".");
  if (moneda === "PYG") {
    const r = redondear(e || "0", f, 0);
    // Menos de medio guaraní (y más de cero): no se redondea a cero (sería mentir).
    if (/^0+$/.test(r.entero)) return { texto: `${signo}1`, menor: true };
    return { texto: `${signo}${agrupar(r.entero)}`, menor: false };
  }
  let r = redondear(e || "0", f, 2);
  if (/^0+$/.test(r.entero + r.fraccion)) {
    // Menos de un centavo: no se redondea a cero (sería mentir); se muestran hasta 4 decimales.
    r = redondear(e || "0", f, 4);
    if (/^0+$/.test(r.entero + r.fraccion)) return { texto: `${signo}0,0001`, menor: true };
  }
  return { texto: `${signo}${agrupar(r.entero)},${r.fraccion}`, menor: false };
}

/** `cero` es lo que se dice de un cero conocido: «Sin costo» por defecto; un margen o una venta lo dicen con sus palabras. */
export function textoImporte(v: ImporteApi, cero = "Sin costo"): string {
  if (v.importe === null) return "Sin dato";
  const faltan = v.sin_dato > 0 ? `${v.sin_dato} sin dato` : "";
  if (esCero(v.importe)) return faltan || cero;
  const c = cifra(v.importe, v.moneda);
  const base = c.menor ? `${c.texto.startsWith("-") ? "mayor que" : "menos de"} ${simbolo(v.moneda)} ${c.texto}` : `${simbolo(v.moneda)} ${c.texto}`;
  return faltan ? `${base} + ${faltan}` : base;
}

/** Varios totales (uno por moneda: nunca se suman entre monedas). */
export function textoImportes(totales: readonly ImporteApi[], incluido: boolean, cero = "Sin costo"): string {
  if (totales.length === 0) return incluido ? "Incluido en tu plan" : cero;
  const partes = totales.map((t) => textoImporte(t, cero));
  if (incluido) partes.push("el resto, incluido en tu plan");
  return partes.join(" · ");
}

export function Importe({
  valor,
  incluido = false,
  estimado = false,
  cero = "Sin costo",
}: {
  valor: ImporteApi | readonly ImporteApi[] | null;
  incluido?: boolean;
  estimado?: boolean;
  /** Cómo se dice un cero conocido (y la lista vacía): «Sin costo» salvo que sea una venta o un margen. */
  cero?: string;
}) {
  const texto = valor === null ? "Sin dato" : textoImportes(Array.isArray(valor) ? (valor as readonly ImporteApi[]) : [valor as ImporteApi], incluido, cero);
  return (
    <span className="tabular-nums">
      {texto}
      {estimado ? <span className="ms-1 text-xs text-muted-foreground">(estimado)</span> : null}
    </span>
  );
}
