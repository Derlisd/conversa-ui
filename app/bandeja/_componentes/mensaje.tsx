"use client";

import { Bot, Check, CheckCheck, CircleAlert, Clock3, FileText, FileX2, Lock, MapPin, RotateCw, Zap } from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button, cn } from "@/components/ui";
import { frasesDeCriterio } from "@/lib/bandeja/criterio";
import { autorVisible, fraseDeEvento } from "@/lib/bandeja/frases";
import type { Nombres } from "@/lib/bandeja/nombres";
import { DATOS_BORRADOS } from "@/lib/contacto";
import { notaLegible } from "@/lib/bandeja/nota-derivacion";
import { ahoraDelServidor } from "@/lib/bandeja/reloj";
import type { CriterioBot, EstadoMensaje, ItemHilo, MensajeHilo, NotaHilo } from "@/lib/bandeja/tipos";
import { formatearHora } from "@/lib/formato";

/** Solo direcciones web (o un archivo de esta misma pestaña): el resto, `javascript:` incluido, no llega a ser un enlace. */
function urlSegura(url: string | null): string | null {
  try {
    return url && ["http:", "https:", "blob:"].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}

const AFUERA = { target: "_blank", rel: "noopener noreferrer", referrerPolicy: "no-referrer" } as const;
const ENLACE = /https?:\/\/[^\s<>"]+/gi;

/** El texto tal cual, con las direcciones web como enlaces. Nunca se interpreta como HTML. */
function Texto({ children }: { children: string }) {
  const partes: ReactNode[] = [];
  let desde = 0;
  for (const m of children.matchAll(ENLACE)) {
    const url = m[0].replace(/[.,;:!?'")\]}*_~]+$/, "");
    if (!urlSegura(url)) continue;
    partes.push(
      children.slice(desde, m.index),
      <a key={m.index} href={url} {...AFUERA} className="font-medium text-primary underline underline-offset-2">
        {url}
      </a>,
    );
    desde = m.index + url.length;
  }
  return (
    <p className="break-words whitespace-pre-wrap">
      {partes}
      {children.slice(desde)}
    </p>
  );
}

const DOCUMENTOS: Record<string, string> = {
  "application/pdf": "Documento PDF",
  "application/msword": "Documento de Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Documento de Word",
  "application/vnd.ms-excel": "Planilla de Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Planilla de Excel",
  "text/plain": "Archivo de texto",
};

/** Los enlaces firmados dicen cuándo vencen (`exp`, en segundos). */
function yaVencio(url: string) {
  const exp = Number(new URL(url).searchParams.get("exp") || NaN);
  return exp * 1000 < ahoraDelServidor();
}

/**
 * El archivo, directo de su enlace firmado. Se queda con el primer enlace que sirvió (cada relectura trae otro, y cambiarlo
 * cortaría un audio a la mitad); cuando ese falla pide releer una vez y pasa al nuevo.
 */
function Adjunto({ adjunto, onVencido }: { adjunto: NonNullable<MensajeHilo["adjunto"]>; onVencido(): void }) {
  const url = urlSegura(adjunto.url);
  const [fija, setFija] = useState(url);
  const [fallida, setFallida] = useState<string | null>(null);
  const releido = useRef(false);
  /** El enlace vencido que se tocó. */
  const tocado = useRef<string | null>(null);
  if (url && url !== fija && (!fija || fallida === fija)) setFija(url);

  const mime = adjunto.mime.split(";")[0].trim().toLowerCase();
  const [familia] = mime.split("/");

  // Se tocó un enlace vencido: cuando llega el nuevo se abre solo (el navegador lo permite por unos segundos desde el toque).
  useEffect(() => {
    if (!tocado.current || !url || url === tocado.current) return;
    tocado.current = null;
    window.open(url, "_blank", "noopener,noreferrer");
  }, [url]);

  function alFallar() {
    setFallida(fija);
    if (releido.current) return;
    releido.current = true;
    onVencido();
  }
  const alCargar = () => {
    releido.current = false;
  };
  const alTocar = (e: React.MouseEvent) => {
    if (!url || !yaVencio(url)) return;
    e.preventDefault();
    tocado.current = url;
    onVencido();
  };

  if (!url || !fija || fallida === fija) {
    return (
      <p className={cn("flex items-center gap-2 text-muted-foreground", familia === "image" && url && "h-48 w-56 max-w-full justify-center rounded-lg bg-muted")}>
        <FileText aria-hidden className="size-4 shrink-0" />
        Archivo no disponible
      </p>
    );
  }
  if (familia === "image") {
    // Alto fijo: que termine de cargar no mueve lo que se está leyendo.
    return (
      <a href={url} {...AFUERA} onClick={alTocar} className="block h-48 w-56 max-w-full overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {/* eslint-disable-next-line @next/next/no-img-element -- el enlace es firmado y vence: el optimizador de Next no puede guardarlo. */}
        <img src={fija} alt="Imagen" referrerPolicy="no-referrer" loading="lazy" onError={alFallar} onLoad={alCargar} className="size-full object-cover" />
      </a>
    );
  }
  // `<audio>` y `<video>` no tienen `referrerPolicy`: para ellos rige la de la página (`referrer` en `app/bandeja/layout.tsx`).
  if (familia === "audio") return <audio controls preload="none" src={fija} onError={alFallar} onCanPlay={alCargar} aria-label="Audio" className="h-11 w-64 max-w-full" />;
  if (familia === "video") return <video controls preload="metadata" src={fija} onError={alFallar} onCanPlay={alCargar} aria-label="Video" className="h-48 w-64 max-w-full rounded-lg bg-muted" />;
  return (
    <a href={url} {...AFUERA} onClick={alTocar} className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary">
      <FileText aria-hidden className="size-4 shrink-0 text-primary" />
      {DOCUMENTOS[mime] ?? "Archivo"}
    </a>
  );
}

const FAMILIAS: Record<string, string> = { image: "la foto", audio: "el audio", video: "el video" };

function Faltante({ falta, sale }: { falta: NonNullable<MensajeHilo["adjunto_faltante"]>; sale: boolean }) {
  const pendiente = falta.estado === "PENDIENTE";
  const Icono = pendiente ? Clock3 : FileX2;
  return (
    <p className="flex items-center gap-2 text-muted-foreground">
      <Icono aria-hidden className="size-4 shrink-0" />
      <span>{pendiente ? `Estamos trayendo ${FAMILIAS[falta.mime?.split("/")[0] ?? ""] ?? "el archivo"}…` : `No se pudo traer el archivo${sale ? "" : ": pedile que lo mande de nuevo"}`}</span>
    </p>
  );
}

const ENTREGA: Record<EstadoMensaje, { texto: string; Icono: typeof Check; clase?: string }> = {
  ENCOLADO: { texto: "Enviando", Icono: Clock3 },
  ENVIADO: { texto: "Enviado", Icono: Check },
  ENTREGADO: { texto: "Entregado", Icono: CheckCheck },
  LEIDO: { texto: "Leído", Icono: CheckCheck, clase: "text-info-ink" },
  FALLIDO: { texto: "Falló", Icono: CircleAlert, clase: "font-medium text-bad-ink" },
};

const APP_DE_ORIGEN = { INSTAGRAM: "Desde Instagram", FACEBOOK: "Desde Facebook" } as const;

const Hora = ({ fecha }: { fecha: string }) => <time dateTime={fecha}>{formatearHora(new Date(fecha))}</time>;

function Burbuja({ m, yo, local, borrada, onVencido }: { m: MensajeHilo; yo: string; local?: string; borrada?: boolean; onVencido(): void }) {
  const sale = m.direccion === "SALIENTE";
  const { texto: entrega, Icono, clase } = ENTREGA[m.estado];
  const incierto = sale && m.estado === "FALLIDO" && m.envio_incierto === true;
  const borrado = Boolean(m.borrado_en);
  const nada = !borrado && !m.texto && !m.adjunto && !m.adjunto_faltante && !m.ubicacion && !m.transcripcion;
  return (
    <div
      className={cn(
        "flex max-w-[min(85%,36rem)] flex-col gap-1.5 rounded-2xl border px-3 py-2 text-sm leading-relaxed",
        sale ? "self-end rounded-br-md border-primary/20 bg-primary/10" : "self-start rounded-bl-md border-line bg-surface",
        m.estado === "FALLIDO" && sale && (incierto ? "border-warn/60" : "border-bad/40"),
      )}
    >
      {sale ? (
        <p className="flex items-center gap-1 text-[11px] font-medium text-ink/75">
          {m.autor.tipo === "bot" && <Bot aria-hidden className="size-3" />}
          {m.autor.tipo === "automatizacion" && <Zap aria-hidden className="size-3" />}
          {m.origen_externo ? APP_DE_ORIGEN[m.origen_externo] : autorVisible(m.autor, yo)}
          {m.plantilla && " · Plantilla"}
        </p>
      ) : (
        <span className="sr-only">Cliente:</span>
      )}
      {m.adjunto && <Adjunto adjunto={m.adjunto} onVencido={onVencido} />}
      {!m.adjunto && m.adjunto_faltante && <Faltante falta={m.adjunto_faltante} sale={sale} />}
      {m.ubicacion && (
        <a
          href={`https://www.google.com/maps?q=${m.ubicacion.latitud},${m.ubicacion.longitud}`}
          {...AFUERA}
          className="flex w-fit items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MapPin aria-hidden className="size-4 text-primary" />
          Ver en el mapa
        </a>
      )}
      {m.texto && <Texto>{m.texto}</Texto>}
      {m.transcripcion && (
        <div className="border-l-2 border-line pl-2 text-[13px] text-muted-foreground">
          <span className="block text-[11px] font-medium">Transcripción</span>
          <p className="break-words whitespace-pre-wrap">{m.transcripcion}</p>
        </div>
      )}
      {borrado && <p className="text-muted-foreground italic">{borrada ? DATOS_BORRADOS : "La persona borró este mensaje"}</p>}
      {nada && <p className="text-muted-foreground italic">Este tipo de mensaje no se puede mostrar acá</p>}
      <p className={cn("flex items-center gap-1 self-end text-[11px]", sale ? "text-ink/75" : "text-muted-foreground", sale && clase, incierto && "text-warn-ink")}>
        {m.editado_en && !borrado && <span>Editado</span>}
        <Hora fecha={m.fecha} />
        {sale && (
          <>
            <Icono aria-hidden className="size-3 shrink-0" />
            <span>
              {local ?? (incierto ? "Pudo haberle llegado al cliente" : entrega)}
              {m.estado === "FALLIDO" && !incierto && m.error_legible && `: ${m.error_legible}`}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

/** Plegado, bajo la respuesta del bot: con qué datos recomendó. `<details>`: se abre con el teclado sin nada más. */
function PorQue({ criterio, administra }: { criterio: CriterioBot; administra?: boolean }) {
  return (
    <details className="max-w-[min(85%,36rem)] self-end text-xs">
      <summary className="cursor-pointer rounded-md px-1 py-1 text-right font-medium text-primary outline-none select-none focus-visible:ring-2 focus-visible:ring-primary pointer-coarse:py-3">¿Por qué recomendó esto?</summary>
      <div className="mt-1 rounded-xl border border-line bg-muted px-3 py-2 leading-relaxed break-words">
        <p>{frasesDeCriterio(criterio).join(" ")}</p>
        {administra && (
          <p className="mt-1">
            <Link href="/bot/guia" className="font-medium text-primary underline underline-offset-2">
              Cambiar la guía de venta
            </Link>
          </p>
        )}
      </div>
    </details>
  );
}

/** El texto de la nota con las menciones resaltadas (la más larga primero: «Ana María» antes que «Ana»). */
function conMenciones(texto: string, nombres: string[]): ReactNode[] {
  const [nombre, ...resto] = [...new Set(nombres.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!nombre) return [texto];
  return texto.split(`@${nombre}`).flatMap((parte, i) => [...(i ? [<strong key={`${nombre}-${i}`} className="font-semibold text-warn-ink">{`@${nombre}`}</strong>] : []), ...conMenciones(parte, resto)]);
}

function Nota({ n, yo, local }: { n: NotaHilo; yo: string; local?: string }) {
  const texto = n.autor.tipo === "sistema" ? (notaLegible(n.texto) ?? "") : n.texto;
  const autor = n.autor.tipo === "sistema" ? "Sistema" : autorVisible({ ...n.autor, tipo: "persona" }, yo);
  return (
    <div className="flex max-w-[min(85%,36rem)] flex-col gap-1 self-end rounded-2xl rounded-br-md border border-dashed border-warn/50 bg-warn-soft px-3 py-2 text-sm leading-relaxed">
      <p className="flex items-center gap-1 text-[11px] font-semibold text-warn-ink">
        <Lock aria-hidden className="size-3" />
        Nota interna · {autor}
      </p>
      <p className="break-words whitespace-pre-wrap">
        {conMenciones(
          texto,
          n.menciones.map((p) => p.nombre),
        )}
      </p>
      <p className="self-end text-[11px] text-ink/75">
        <Hora fecha={n.fecha} />
        {local && ` · ${local}`}
      </p>
    </div>
  );
}

const Centrado = ({ children, fuerte }: { children: ReactNode; fuerte?: boolean }) => (
  <p className={cn("max-w-[90%] self-center rounded-full px-3 py-1 text-center text-[11px] text-balance", fuerte ? "bg-accent font-medium text-ink/75" : "bg-muted text-muted-foreground")}>{children}</p>
);

export type Reintento = { ofrecer: boolean; corriendo: boolean; aviso?: string; hecho?: boolean };

type Props = {
  item: ItemHilo;
  yo: string;
  nombres: Nombres;
  /** La versión de `nombres`: al llegar los que faltaban se vuelve a dibujar. */
  version: number;
  reintento?: Reintento;
  /** Todavía no lo registró la API: cómo va. */
  local?: string;
  onReintentar(m: MensajeHilo): void;
  onVencido(mensajeId: string): void;
  borrada?: boolean;
  /** Puede cambiar la guía de venta: se le ofrece el enlace. */
  administra?: boolean;
};

const iguales = (a: Props, b: Props) =>
  a.item === b.item &&
  a.yo === b.yo &&
  a.nombres === b.nombres &&
  (a.version === b.version || a.item.clase !== "evento") &&
  a.reintento?.ofrecer === b.reintento?.ofrecer &&
  a.reintento?.corriendo === b.reintento?.corriendo &&
  a.reintento?.aviso === b.reintento?.aviso &&
  a.reintento?.hecho === b.reintento?.hecho &&
  a.local === b.local &&
  a.borrada === b.borrada &&
  a.administra === b.administra &&
  a.onReintentar === b.onReintentar &&
  a.onVencido === b.onVencido;

/** Un ítem del hilo. Memorizado: escribir o desplazarse no vuelve a dibujar el historial. */
export const Mensaje = memo(function Mensaje({ item, yo, nombres, reintento, local, onReintentar, onVencido, borrada, administra }: Props) {
  if (item.clase === "ciclo") return <Centrado fuerte>{item.texto}</Centrado>;
  if (item.clase === "evento") {
    return (
      <Centrado>
        {fraseDeEvento(item, nombres.nombre)} · <Hora fecha={item.fecha} />
      </Centrado>
    );
  }
  if (item.clase === "nota") return <Nota n={item} yo={yo} local={local} />;
  return (
    <>
      <Burbuja m={item} yo={yo} local={local} borrada={borrada} onVencido={() => onVencido(item.id)} />
      {item.criterio && !item.borrado_en && !borrada && <PorQue criterio={item.criterio} administra={administra} />}
      {reintento?.hecho && <p className="self-end text-[11px] text-muted-foreground">Se volvió a enviar</p>}
      {reintento?.aviso && (
        <p role="alert" className="max-w-[min(85%,36rem)] self-end text-right text-xs text-bad-ink">
          {reintento.aviso}
        </p>
      )}
      {reintento?.ofrecer && (
        <Button type="button" variant="outline" size="sm" className="self-end" disabled={reintento.corriendo} onClick={() => onReintentar(item)}>
          <RotateCw aria-hidden className={cn(reintento.corriendo && "animate-spin")} />
          Reintentar
        </Button>
      )}
    </>
  );
}, iguales);
