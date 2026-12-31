"use client";

import { ChevronDown, RotateCw, Sparkles } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";
import { Button, cn, Etiqueta, Skeleton } from "@/components/ui";
import { notaLegible } from "@/lib/bandeja/nota-derivacion";
import { personaActual } from "@/lib/bandeja/persona";
import type { BriefPublico } from "@/lib/bandeja/tipos";

/** Cómo la dejó cada persona. Solo la preferencia: nada de la conversación se guarda en el navegador. */
const clave = () => ["bandeja:franja", personaActual()].filter(Boolean).join(":");
const oyentes = new Set<() => void>();
/** Con el almacenamiento bloqueado vale hasta recargar. */
let sinGuardar: boolean | null = null;

function leerPlegada(): boolean {
  try {
    const v = localStorage.getItem(clave());
    if (v) return v === "plegada";
  } catch {
    if (sinGuardar !== null) return sinGuardar;
  }
  // En el celular taparía media conversación.
  return window.matchMedia?.("(max-width: 47.99rem)").matches ?? false;
}
function plegar(plegada: boolean) {
  sinGuardar = plegada;
  try {
    localStorage.setItem(clave(), plegada ? "plegada" : "abierta");
  } catch {
    // Queda en `sinGuardar`.
  }
  oyentes.forEach((f) => f());
}
function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

type Props = {
  brief: BriefPublico | null;
  /** Hay uno en camino. */
  preparando: boolean;
  onActualizar?(): void;
  /** Pedir una respuesta con esta indicación. Sin esto no se ofrece. */
  onUsar?(accion: string): void;
  /** Hacer la próxima acción cuando no es escribirle: reemplaza a «Preparar respuesta». */
  hacer?: { texto: string; ocupado?: boolean; onHacer(): void };
};

/**
 * «Lo que tenés que saber»: qué quiere el cliente y qué hacer ahora. Plegada, en una línea; abierta, corta, para dejarle el lugar al
 * hilo: los textos enteros, el motivo y la nota están en «Ver detalle».
 */
export function FranjaBrief({ brief, preparando, onActualizar, onUsar, hacer }: Props) {
  const plegada = useSyncExternalStore(suscribir, leerPlegada, () => true);
  const [detalle, setDetalle] = useState(false);
  const id = useId();
  if (!brief) return null;

  const nota = notaLegible(brief.nota);
  const { motivo, resumen, proxima_accion: accion, desactualizado } = brief;
  const deIa = Boolean(resumen || accion);
  // Sin nada de la IA, el motivo es lo que hay que saber.
  const hayDetalle = deIa || Boolean(nota);
  const recorte = detalle ? undefined : "line-clamp-2";
  const enUnaLinea = accion ?? resumen ?? motivo;
  const boton = hacer ?? (accion && onUsar ? { texto: "Preparar respuesta", ocupado: false, onHacer: () => onUsar(accion) } : null);
  const usar = accion && boton && (
    <Button type="button" size="sm" variant={plegada ? "ghost" : "default"} className={cn("h-7", plegada && "hidden text-brand-dark hover:text-brand-dark dark:text-brand-light dark:hover:text-brand-light @2xl:inline-flex")} disabled={boton.ocupado} onClick={boton.onHacer}>
      {boton.texto}
    </Button>
  );

  return (
    <section aria-label="Lo que tenés que saber" className="shrink-0 border-b border-primary/20 bg-primary/5 text-sm">
      <div className="flex items-center @3xl/marco:pr-3">
        <button
          type="button"
          aria-expanded={!plegada}
          aria-controls={plegada ? undefined : id}
          onClick={() => plegar(!plegada)}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset @3xl/marco:px-4 pointer-coarse:min-h-11"
        >
          {deIa && <Sparkles aria-hidden className="size-4 shrink-0 text-primary" />}
          {plegada ? (
            <>
              <span className="sr-only">Lo que tenés que saber{deIa && ", escrito por IA"}. </span>
              {/* En lo angosto, dos renglones en el mismo alto: la próxima acción se tiene que poder leer sin abrir. */}
              <span className="line-clamp-2 min-w-0 flex-1 leading-snug wrap-anywhere @md:line-clamp-1">
                <span className="text-ink/75">{accion ? "Próxima acción: " : resumen ? "" : "Motivo: "}</span>
                <span className="font-medium">{enUnaLinea}</span>
                {preparando && !desactualizado && <span className="block text-xs text-ink/75 @md:hidden">Preparando el resumen…</span>}
              </span>
              {preparando && <span className="hidden shrink-0 text-xs text-ink/75 @md:inline">{desactualizado ? "Actualizando…" : "Preparando el resumen…"}</span>}
              {desactualizado && <RotateCw aria-hidden className={cn("size-3.5 shrink-0 @md:hidden", preparando ? "text-ink/75" : "text-warn-ink")} />}
              {desactualizado && !preparando && (
                <Etiqueta tono="warn" className="sr-only shrink-0 @md:not-sr-only @md:px-2 @md:py-0.5">
                  Hay mensajes nuevos
                </Etiqueta>
              )}
            </>
          ) : (
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="truncate text-xs font-semibold text-primary">Lo que tenés que saber</span>
              {deIa && (
                <Etiqueta tono="marca" className="bg-surface">
                  Escrito por IA
                </Etiqueta>
              )}
            </span>
          )}
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-ink/75 transition-transform motion-reduce:transition-none", !plegada && "rotate-180")} />
        </button>
        {plegada && usar}
        {!plegada && hayDetalle && (
          <Button type="button" variant="ghost" size="sm" aria-expanded={detalle} aria-controls={id} className="mr-1 h-7 shrink-0 text-xs text-brand-dark hover:text-brand-dark dark:text-brand-light dark:hover:text-brand-light @3xl/marco:mr-0 pointer-coarse:h-11" onClick={() => setDetalle(!detalle)}>
            {detalle ? "Ocultar detalle" : "Ver detalle"}
          </Button>
        )}
      </div>
      {!plegada && (
        <div id={id} className="flex max-h-[min(15rem,38dvh)] flex-col gap-1.5 overflow-y-auto overscroll-contain px-3 pb-2.5 @3xl/marco:px-4">
          {resumen && <p className={cn("shrink-0 leading-snug wrap-anywhere", recorte)}>{resumen}</p>}
          {brief.estado === "PENDIENTE" && preparando && (
            <div role="status" className="flex flex-col gap-2 py-1">
              <p className="text-xs text-ink/75">Preparando el resumen…</p>
              <Skeleton className="h-3 w-4/5 motion-reduce:animate-none" />
              <Skeleton className="h-3 w-3/5 motion-reduce:animate-none" />
            </div>
          )}
          {accion && (
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className={cn("min-w-0 flex-1 basis-56 leading-snug wrap-anywhere", recorte)}>
                <span className="text-ink/75">Próxima acción: </span>
                <span className="font-semibold">{accion}</span>
              </p>
              {usar}
            </div>
          )}
          {desactualizado && (
            <p role="status" className="flex flex-wrap items-center gap-x-2 text-xs text-ink/75">
              {preparando ? "Hay mensajes nuevos: actualizando…" : "Hay mensajes nuevos que este resumen no leyó."}
              {!preparando && onActualizar && (
                <Button type="button" variant="ghost" size="xs" className="text-brand-dark hover:text-brand-dark dark:text-brand-light dark:hover:text-brand-light pointer-coarse:h-9" onClick={onActualizar}>
                  <RotateCw aria-hidden />
                  Actualizar
                </Button>
              )}
            </p>
          )}
          {(!deIa || detalle) && (
            <div className={cn("flex shrink-0 flex-col gap-0.5 leading-snug wrap-anywhere", deIa && "border-t border-primary/15 pt-1.5 text-xs text-ink/75")}>
              <p>
                <span className="text-ink/75">Motivo: </span>
                {motivo}
              </p>
              {detalle && nota && <p className="whitespace-pre-line">{nota}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
