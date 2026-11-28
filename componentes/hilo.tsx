import { cantidadEnPalabras, formatearDuracion } from "@/lib/formato";
import estilos from "./hilo.module.css";

/**
 * El hilo de una entrega (§7): la línea del tiempo de sus intentos, con la distancia entre nodos
 * proporcional al tiempo REAL entre ellos (no un dibujo parejo). Lo que se ve de un vistazo es "esto
 * reintentó cinco veces en medio minuto y se rindió".
 *
 * **Qué dice cada tiempo.** `creado_en` de un intento es el CIERRE del intento (la fila se escribe después
 * de que el POST terminó), no su salida: por eso el texto dice "cerró a los N s", nunca "salió a los N s".
 * El eje va de la creación de la entrega al último intento registrado; es ese último intento —y no
 * `entregado_en`, que queda en null cuando una entrega se rinde— el que marca el corte de una rendida.
 *
 * **Lo que no puede afirmar.** La API trae a lo sumo los últimos `TOPE_INTENTOS` por entrega, y el
 * contador `intentos` de la entrega se reinicia en cada reintento manual (las filas no se borran), así que
 * ni "estos son todos" ni "faltan tantos" se pueden deducir sin más: el hilo avisa del tope y del faltante
 * contado, y no toma por una falta el caso inverso (más filas que contador).
 *
 * **El dibujo es un SVG con `preserveAspectRatio="none"`**, así que se estira. Los nodos son líneas de
 * largo cero con tapa redonda y trazo que no escala (siguen siendo círculos) y los textos son HTML sobre el
 * mismo eje. Es `role="img"` con un `aria-label` que dice en palabras lo mismo que el dibujo: es la única
 * forma en que esa información existe para quien no lo ve.
 *
 * **Ningún texto de error de la API llega a la pantalla tal cual**: `describirFalla` lo reduce a una
 * descripción propia (`HTTP 500`, tiempo de espera agotado, no se pudo conectar). El texto de un error de
 * red puede traer un nombre de host, y el de una entrega rendida puede venir de un tercero.
 */

export type EstadoEntrega = "PENDIENTE" | "ENTREGADA" | "RENDIDA" | "CANCELADA";
export type IntentoDetalle = { status: number | null; error: string | null; /** ISO 8601: el cierre del intento. */ creado_en: string };

/** Lo máximo que la API devuelve por entrega (`TOPE_INTENTOS_POR_ENTREGA`): los más recientes. */
export const TOPE_INTENTOS = 50;
/** Ancho del lienzo del SVG; las coordenadas son de este espacio, que el SVG estira al ancho real. */
export const ANCHO = 1000;
/** Hasta dónde llega el eje (el último intento cae acá): lo que sobra a la derecha es para el veredicto. */
export const ZONA = 640;
const ALTO = 24;
const Y = ALTO / 2;
/** Dos marcas de tiempo más cerca que esto (de ANCHO) se escalonan en dos filas para no pisarse. */
const SEPARACION_MINIMA = 80;
/**
 * Una pausa más larga que esto entre dos intentos no es backoff (el exponencial por defecto cierra todo en
 * ~30 s): es alguien que reintentó a mano horas después. Dibujada a escala aplastaría todo lo demás contra
 * el origen (se vio con una entrega reintentada 2 h más tarde: cinco nodos amontonados en un punto), así que
 * se dibuja como una ruptura de ancho fijo con su duración escrita, y la escala sigue valiendo a cada lado.
 */
export const PAUSA_LARGA_MS = 10 * 60_000;
const FRACCION_RUPTURA = 0.1;

type Descripcion = { texto: string; frase: string };

/** Reduce el fallo de un intento a una descripción propia. Nunca devuelve el texto crudo de `error`. */
export function describirFalla(status: number | null, error: string | null): Descripcion {
  const http = status !== null && status > 0 ? status : /^HTTP (\d{3})$/.exec(error ?? "")?.[1];
  if (http !== undefined) return { texto: `HTTP ${http}`, frase: `con HTTP ${http}` };
  if (/timeout|timed out|aborted/i.test(error ?? "")) return { texto: "sin respuesta a tiempo", frase: "por tiempo de espera agotado" };
  return { texto: "sin conexión", frase: "porque no se pudo conectar" };
}

const MOTIVOS_PROPIOS = /^destino no permitido \((esquema|host_interno|dns|fuera_de_allowlist)\)$/;

export type Nodo = {
  x: number;
  /** Desde la creación de la entrega, siempre: la posición de un nodo nunca es relativa a otro. */
  ms: number;
  ok: boolean;
  descripcion: Descripcion | null;
  fila: 0 | 1;
  /** Lo que se escribe bajo el nodo: el tiempo desde la creación; tras una pausa larga, el salto desde el nodo anterior (el primero, nada: lo dice la ruptura). */
  marca: string;
};
export type Segmento = { x1: number; x2: number; ok: boolean };
/** Una pausa larga dibujada como ruptura: de `x1` a `x2`, de `ms` de duración. */
export type Ruptura = { x1: number; x2: number; ms: number; /** Cantidad de intentos que hubo antes. */ despuesDeIntento: number };
export type Hilo = {
  nodos: Nodo[];
  segmentos: Segmento[];
  rupturas: Ruptura[];
  /** El corte de una entrega rendida: donde cerró su último intento REAL. */
  corte: { x: number; ms: number } | null;
  /** Lo que todavía no pasó (el próximo intento de una pendiente). */
  futuro: { x1: number; x2: number } | null;
  veredicto: { texto: string; tono: "mal" | "bien" | "atencion" | "quieto"; x: number };
  /** Hay tantos registros como el tope de la API: puede haber más antiguos. */
  truncado: boolean;
  etiqueta: string;
  /** La cuenta que la fila escribe junto al hilo: SALE DE LAS MISMAS filas que el dibujo (nunca de `intentos`, que se reinicia en cada reintento). */
  resumen: string;
};

type Entrada = { intentos: IntentoDetalle[]; creadoEn: string; estado: EstadoEntrega; /** `webhook_entregas.intentos`. */ contados?: number; /** `webhook_entregas.ultimo_error`. */ ultimoError?: string | null };

const NOMBRE_ESTADO: Record<EstadoEntrega, string> = { PENDIENTE: "pendiente", ENTREGADA: "entregada", RENDIDA: "rendida", CANCELADA: "cancelada" };

function etiquetaSinIntentos({ estado, contados, ultimoError }: Entrada): { etiqueta: string; leyenda: string } {
  const partes = ["Sin intentos registrados"];
  if (estado === "PENDIENTE" && !contados) {
    return { etiqueta: "Sin intentos registrados: todavía no se intentó.", leyenda: "todavía no se intentó" };
  }
  let etiqueta = partes[0] + ".";
  if (contados) etiqueta += ` La entrega cuenta ${contados === 1 ? "un intento" : `${contados} intentos`}, pero no hay registro de cuándo ocurrieron.`;
  if (ultimoError && MOTIVOS_PROPIOS.test(ultimoError)) etiqueta += ` Motivo: ${ultimoError}.`;
  etiqueta += ` Está ${NOMBRE_ESTADO[estado]}.`;
  return { etiqueta, leyenda: "sin registro de intentos" };
}

/** Todo lo que el dibujo y su etiqueta dicen, calculado aparte para poder probarlo sin un navegador. */
export function calcularHilo(entrada: Entrada): Hilo {
  const { creadoEn, estado, contados } = entrada;
  const origen = Date.parse(creadoEn);
  const filas = entrada.intentos
    .map((i) => ({ ...i, ms: Math.max(0, Date.parse(i.creado_en) - origen) }))
    .filter((i) => Number.isFinite(i.ms))
    .sort((a, b) => a.ms - b.ms);

  if (filas.length === 0) {
    const { etiqueta, leyenda } = etiquetaSinIntentos(entrada);
    const tono = estado === "RENDIDA" ? "mal" : estado === "CANCELADA" ? "atencion" : "quieto";
    return { nodos: [], segmentos: [], rupturas: [], corte: null, futuro: null, veredicto: { texto: leyenda, tono, x: 0 }, truncado: false, etiqueta, resumen: `${contados ?? 0} contados, sin registro` };
  }

  const ultimoMs = filas[filas.length - 1].ms;
  const huecos = filas.map((f, i) => f.ms - (i === 0 ? 0 : filas[i - 1].ms));
  const esRuptura = huecos.map((h) => h > PAUSA_LARGA_MS);
  const cantidadRupturas = esRuptura.filter(Boolean).length;
  const anchoRuptura = ZONA * FRACCION_RUPTURA;
  const normal = huecos.reduce((a, h, i) => a + (esRuptura[i] ? 0 : h), 0);
  const escala = normal > 0 ? (ZONA - cantidadRupturas * anchoRuptura) / normal : 0;

  // Sin pausas largas la posición es exactamente `ms / último * ZONA`. Si todo cerró en el mismo instante de la
  // creación no hay escala: el intento va al final del eje, no encima del origen (sería una línea de cero largo).
  const xs: number[] = [];
  let acumulado = 0;
  filas.forEach((f, i) => {
    acumulado += esRuptura[i] ? anchoRuptura : huecos[i] * escala;
    xs.push(cantidadRupturas === 0 ? (ultimoMs > 0 ? (f.ms / ultimoMs) * ZONA : ZONA) : acumulado);
  });

  let anterior = -Infinity;
  let filaAnterior: 0 | 1 = 1;
  let trasPausa = false;
  const nodos: Nodo[] = filas.map((i, k) => {
    const x = xs[k];
    const ok = i.error === null;
    const fila: 0 | 1 = x - anterior < SEPARACION_MINIMA ? ((1 - filaAnterior) as 0 | 1) : 0;
    anterior = x;
    filaAnterior = fila;
    const primeroTrasPausa = esRuptura[k];
    if (primeroTrasPausa) trasPausa = true;
    const marca = !trasPausa ? formatearDuracion(i.ms) : primeroTrasPausa ? "" : `+${formatearDuracion(huecos[k])}`;
    return { x, ms: i.ms, ok, descripcion: ok ? null : describirFalla(i.status, i.error), fila, marca };
  });

  const rupturas: Ruptura[] = nodos.flatMap((n, k) => (esRuptura[k] ? [{ x1: k === 0 ? 0 : nodos[k - 1].x, x2: n.x, ms: huecos[k], despuesDeIntento: k }] : []));
  const segmentos: Segmento[] = nodos
    .map((n, k) => ({ x1: k === 0 ? 0 : nodos[k - 1].x, x2: n.x, ok: n.ok, ruptura: esRuptura[k] }))
    .filter((sg) => sg.x2 > sg.x1 && !sg.ruptura)
    .map(({ x1, x2, ok }) => ({ x1, x2, ok }));

  const ultimo = nodos[nodos.length - 1];
  const corte = estado === "RENDIDA" ? { x: ultimo.x, ms: ultimo.ms } : null;
  const futuro = estado === "PENDIENTE" ? { x1: ultimo.x, x2: ultimo.x + (ANCHO - ZONA) * 0.22 } : null;
  const truncado = filas.length >= TOPE_INTENTOS;

  const ultimaFalla = ultimo.descripcion;
  const veredicto = ((): Hilo["veredicto"] => {
    switch (estado) {
      case "RENDIDA":
        return { texto: `se rindió · ${ultimaFalla?.texto ?? "sin error registrado"}`, tono: "mal", x: ultimo.x };
      case "ENTREGADA":
        return { texto: ultimo.ok ? `entregada al ${nodos.length}.º intento` : "entregada", tono: "bien", x: ultimo.x };
      case "PENDIENTE":
        return { texto: "pendiente · falta el próximo intento", tono: "atencion", x: ultimo.x + (ANCHO - ZONA) * 0.22 };
      case "CANCELADA":
        return { texto: "cancelada", tono: "atencion", x: ultimo.x };
    }
  })();

  const resumen = `${truncado ? `${nodos.length}+` : nodos.length} ${nodos.length === 1 ? "intento" : "intentos"}`;
  return { nodos, segmentos, rupturas, corte, futuro, veredicto, truncado, resumen, etiqueta: etiquetaConIntentos(entrada, nodos, rupturas, truncado, contados) };
}

function etiquetaConIntentos(entrada: Entrada, nodos: Nodo[], rupturas: Ruptura[], truncado: boolean, contados: number | undefined): string {
  const n = nodos.length;
  const ultimo = nodos[n - 1];
  const dur = formatearDuracion(ultimo.ms);
  const cabeza = `${n === 1 ? "Un intento" : `${cantidadEnPalabras(n)} intentos`} en ${dur}`;

  const fallos = nodos.filter((x) => !x.ok);
  const distintas = (lista: Nodo[]) => [...new Set(lista.map((x) => x.descripcion!.texto))];
  let detalle = "";
  if (fallos.length === n) {
    const dist = distintas(fallos);
    if (n === 1) detalle = `falló ${fallos[0].descripcion!.frase}`;
    else if (dist.length === 1) detalle = `todos fallaron ${fallos[0].descripcion!.frase}`;
    else detalle = `antes: ${distintas(fallos.slice(0, -1)).join(" y ")}; el último falló ${ultimo.descripcion!.frase}`;
  } else if (fallos.length > 0) {
    const previos = fallos.filter((x) => x !== ultimo);
    detalle = `antes: ${distintas(previos).join(" y ")}`;
    if (!ultimo.ok) detalle += `; el último falló ${ultimo.descripcion!.frase}`;
  }

  const pausas = rupturas
    .map((r) => (r.despuesDeIntento === 0 ? ` Tardó ${formatearDuracion(r.ms)} en el primer intento.` : ` Entre el intento ${r.despuesDeIntento} y el ${r.despuesDeIntento + 1} pasaron ${formatearDuracion(r.ms)}.`))
    .join("");
  const desde = `a los ${dur} de recibida`;
  const cierre = {
    RENDIDA: `Se rindió: el último intento cerró ${desde}.`,
    ENTREGADA: ultimo.ok ? `Entregada en el intento ${n}, ${desde}.` : "Entregada.",
    PENDIENTE: "Sigue pendiente: el próximo intento todavía no ocurrió.",
    CANCELADA: "Cancelada: no hubo más intentos.",
  }[entrada.estado];

  let etiqueta = `${cabeza}${detalle ? `, ${detalle}` : ""}.${pausas} ${cierre}`;
  if (truncado) etiqueta += ` Se muestran los últimos ${TOPE_INTENTOS} intentos; pueden faltar los más antiguos.`;
  else if (contados !== undefined && contados > n) etiqueta += ` Hay registro de ${n} de los ${contados} intentos contados.`;
  return etiqueta;
}

const CLASE = (ok: boolean) => (ok ? estilos.bien : estilos.mal);
const porcentaje = (x: number) => `${(x / ANCHO) * 100}%`;

export function Hilo(props: Entrada) {
  const h = calcularHilo(props);
  const sinIntentos = h.nodos.length === 0;
  return (
    <div className={estilos.hilo}>
      <div className={estilos.via}>
        <svg role="img" aria-label={h.etiqueta} viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" className={estilos.svg}>
          {h.segmentos.map((s, i) => (
            <line key={i} data-segmento="" x1={s.x1} x2={s.x2} y1={Y} y2={Y} className={`${estilos.linea} ${CLASE(s.ok)}`} />
          ))}
          {h.rupturas.map((r) => (
            <line key={r.despuesDeIntento} data-ruptura={r.ms} x1={r.x1} x2={r.x2} y1={Y} y2={Y} className={`${estilos.linea} ${estilos.futuro} ${estilos.quieto}`} />
          ))}
          {h.futuro ? <line data-futuro="" x1={h.futuro.x1} x2={h.futuro.x2} y1={Y} y2={Y} className={`${estilos.linea} ${estilos.futuro} ${estilos.quieto}`} /> : null}
          {h.corte ? <line data-corte={h.corte.ms} x1={h.corte.x} x2={h.corte.x} y1={1} y2={ALTO - 1} className={`${estilos.corte} ${estilos.mal}`} /> : null}
          <line data-nodo="origen" x1={0} x2={0} y1={Y} y2={Y} className={`${estilos.nodo} ${estilos.origen} ${estilos.quieto}`} />
          {h.nodos.map((n, i) => (
            <line
              key={i}
              data-nodo="intento"
              data-ms={n.ms}
              data-resultado={n.ok ? "entregado" : "error"}
              x1={n.x}
              x2={n.x}
              y1={Y}
              y2={Y}
              className={`${estilos.nodo} ${CLASE(n.ok)}`}
            />
          ))}
        </svg>
        <div className={estilos.marcas} aria-hidden="true">
          {h.nodos.map((n, i) =>
            n.marca ? (
              <span key={i} className={n.fila === 1 ? `${estilos.marca} ${estilos.baja}` : estilos.marca} style={{ left: porcentaje(n.x) }}>
                {n.marca}
              </span>
            ) : null,
          )}
          {h.rupturas.map((r) => (
            <span key={r.despuesDeIntento} className={estilos.pausa} style={{ left: porcentaje((r.x1 + r.x2) / 2) }}>
              {formatearDuracion(r.ms)} después
            </span>
          ))}
        </div>
        <p className={estilos.veredicto} data-tono={h.veredicto.tono} aria-hidden="true" style={{ left: `calc(${porcentaje(h.veredicto.x)} + ${sinIntentos ? 16 : 20}px)` }}>
          {h.veredicto.texto}
          {h.truncado ? (
            <span className={estilos.truncado} data-truncado="">
              últimos {TOPE_INTENTOS}
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}
