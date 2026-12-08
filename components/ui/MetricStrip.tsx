"use client"

import type { ReactNode } from "react";
import { cn } from "./cn";
import { Button } from "./button";
import { EsqueletoTarjetas } from "./EsqueletoVariantes";
import { useMostrarCarga } from "./useMostrarCarga";
import type { Tono } from "./tonos";

export interface Metrica {
  etiqueta: ReactNode;
  /** Ya formateado (fmtMoneda, etc.). */
  valor: ReactNode;
  detalle?: ReactNode;
  tono?: Tono;
  /** La tarjeta filtra el listado (ej. "Por aprobar"): se vuelve botón. */
  onClick?: () => void;
  /** El filtro de la tarjeta está aplicado. */
  activa?: boolean;
  /** Botón chico al pie (ej. «Generar OP»): queda encima de la capa clicable y no activa el `onClick` de la tarjeta. */
  accion?: { etiqueta: string; onClick: () => void; /** Nombre accesible propio, si varias tarjetas llevan la misma acción (ej. «Generar OP · Vie 16/10»). */ ariaLabel?: string };
  /** Texto de ayuda: el `title` de la tarjeta (en densa reemplaza al de la etiqueta). */
  ayuda?: string;
  /** En densa, el detalle va en su propia línea bajo el valor (no truncado al lado de la etiqueta): para detalles largos. */
  detalleAbajo?: boolean;
}

const COLOR_VALOR: Partial<Record<Tono, string>> = { ok: "text-ok-ink", warn: "text-warn-ink", bad: "text-bad-ink", info: "text-info-ink", marca: "text-primary" };

/** Tira de indicadores arriba de un listado. Se acomoda por el ancho del contenedor. */
export function MetricStrip({
  metricas,
  cargando = false,
  densa = false,
  className,
}: {
  metricas: Metrica[];
  cargando?: boolean;
  /** Tarjetas más angostas y bajas: para 5–6 métricas en una sola fila en notebooks. */
  densa?: boolean;
  className?: string;
}) {
  const mostrarCarga = useMostrarCarga(cargando);
  if (cargando) return <EsqueletoTarjetas n={metricas.length || 4} oculto={!mostrarCarga} className={className} />;
  return (
    <dl
      className={cn(
        "grid gap-3",
        densa ? "grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2" : "grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))]",
        className,
      )}
    >
      {metricas.map((m, i) => {
        // Denso: el detalle va junto a la etiqueta, salvo que pida su propia línea; sin denso, siempre abajo.
        const detalleAbajo = Boolean(m.detalle) && (!densa || m.detalleAbajo);
        return (
          <div
            key={i}
            className={cn(
              "relative rounded-2xl border border-line bg-surface",
              densa ? "px-3 py-2" : "px-4 py-2.5",
              m.onClick && "hover:border-primary/60 has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-ring",
              m.activa && "border-primary",
            )}
          >
            <dt
              title={m.ayuda ?? (densa && typeof m.etiqueta === "string" ? m.etiqueta : undefined)}
              className="flex items-baseline justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground"
            >
              {/* Denso: la etiqueta en una sola línea (truncada, completa en el title). */}
              {m.onClick ? (
                // Botón que cubre toda la tarjeta (after:inset-0): se puede clicar en cualquier parte.
                <button
                  type="button"
                  aria-pressed={m.activa ?? false}
                  onClick={m.onClick}
                  className={cn("uppercase tracking-[inherit] after:absolute after:inset-0 focus-visible:outline-none", densa && "truncate")}
                >
                  {m.etiqueta}
                </button>
              ) : (
                <span className={cn(densa && "truncate")}>{m.etiqueta}</span>
              )}
              {/* Denso: el detalle va a la derecha de la etiqueta, para no sumar una línea a toda la fila. */}
              {densa && m.detalle && !m.detalleAbajo && <span className="truncate font-sans text-[11px] tracking-normal normal-case tabular-nums">{m.detalle}</span>}
            </dt>
            <dd className={cn("mt-0.5 font-display leading-tight font-semibold tabular-nums text-ink", densa ? "text-base" : "text-xl", m.tono && COLOR_VALOR[m.tono])}>
              {m.valor}
            </dd>
            {(detalleAbajo || m.accion) && (
              <dd className={cn("mt-0.5 flex flex-col items-stretch gap-1 text-muted-foreground", densa ? "text-[11px]" : "text-xs")}>
                {detalleAbajo && <span className="min-w-0 tabular-nums">{m.detalle}</span>}
                {m.accion && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={m.accion.ariaLabel}
                    className="relative z-10 h-6 shrink-0 self-end px-2 text-[11px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      m.accion?.onClick();
                    }}
                  >
                    {m.accion.etiqueta}
                  </Button>
                )}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
