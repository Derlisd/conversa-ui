"use client"

import type { ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "./button";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";
import { cn } from "./cn";

export interface OpcionPeriodo {
  valor: string;
  etiqueta: string;
}

export interface BarraListadoProps {
  /** Campo de búsqueda (sin él, la lista se filtra solo desde el panel). */
  busqueda?: { valor: string; onCambiar: (v: string) => void; placeholder: string; etiqueta: string };
  /** Atajos de período (Hoy, Ayer, Esta semana…). En tarjetas angostas se ocultan: el período se elige en Filtros. */
  periodos?: { etiqueta: string; opciones: readonly OpcionPeriodo[]; activo: string | null | undefined; onElegir: (valor: string) => void };
  /** Reemplaza a los períodos mientras está (ej. "Buscando en todo el historial"). */
  aviso?: ReactNode;
  /** Campos del panel "Filtros" (sin él no hay botón). */
  filtros?: ReactNode;
  filtrosActivos?: number;
  /** "Limpiar filtros" al pie del panel. */
  onLimpiar?: () => void;
  /** Panel ancho, para cuando trae muchos campos. */
  filtrosAnchos?: boolean;
  /** Controles propios al lado de Filtros (ej. un interruptor). */
  extra?: ReactNode;
  /** Texto chico al lado (ej. "12 de 40"). */
  conteo?: ReactNode;
  /** Botones de ícono a la derecha (actualizar, exportar…): usar BotonIcono. */
  acciones?: ReactNode;
}

/**
 * Barra estándar de TODO listado (diseño de Comprobantes): una sola fila dentro de la
 * tarjeta de la tabla (`DataTable barra`) con búsqueda, períodos, "Filtros (n)" en un
 * panel y, a la derecha, los botones de ícono. No se arman barras propias.
 */
export function BarraListado({ busqueda, periodos, aviso, filtros, filtrosActivos = 0, onLimpiar, filtrosAnchos = false, extra, conteo, acciones }: BarraListadoProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {busqueda && (
        <div className="relative min-w-[14rem] flex-1 @min-[640px]:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label={busqueda.etiqueta}
            placeholder={busqueda.placeholder}
            value={busqueda.valor}
            onChange={(e) => busqueda.onCambiar(e.target.value)}
            className="h-8 pr-8 pl-8"
          />
          {busqueda.valor && (
            <button
              type="button"
              aria-label={"Limpiar búsqueda"}
              onClick={() => busqueda.onCambiar("")}
              className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}

      {aviso ? (
        <p className="text-xs text-muted-foreground">{aviso}</p>
      ) : (
        periodos && (
          <div role="group" aria-label={periodos.etiqueta} className="flex flex-wrap items-center gap-0.5 @max-[640px]:hidden">
            {periodos.opciones.map((p) => {
              const marcado = periodos.activo === p.valor;
              return (
                <Button
                  key={p.valor}
                  size="sm"
                  variant={marcado ? "secondary" : "ghost"}
                  aria-pressed={marcado}
                  onClick={() => periodos.onElegir(p.valor)}
                  className={cn("h-8 px-2.5 text-xs", marcado && "text-primary")}
                >
                  {p.etiqueta}
                </Button>
              );
            })}
          </div>
        )
      )}

      {filtros && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8">
              <SlidersHorizontal aria-hidden />
              {filtrosActivos > 0 ? `Filtros (${filtrosActivos})` : "Filtros"}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className={cn(
              "flex max-h-[min(80dvh,42rem,var(--radix-popover-content-available-height))] flex-col gap-3 overflow-y-auto",
              filtrosAnchos ? "w-[min(34rem,calc(100vw-2rem))]" : "w-72",
            )}
          >
            {filtros}
            {onLimpiar && (
              <Button variant="ghost" size="sm" onClick={onLimpiar} disabled={filtrosActivos === 0} className="self-start">
                <X aria-hidden />
                {"Limpiar filtros"}
              </Button>
            )}
          </PopoverContent>
        </Popover>
      )}

      {extra}
      {conteo && <span className="text-xs text-muted-foreground tabular-nums">{conteo}</span>}
      {acciones && <div className="ms-auto flex flex-wrap items-center">{acciones}</div>}
    </div>
  );
}

/** Botón de ícono de la barra (actualizar, exportar…), con su nombre en un tooltip. */
export function BotonIcono({
  etiqueta,
  onClick,
  cargando,
  deshabilitado,
  children,
}: {
  etiqueta: string;
  onClick: () => void;
  cargando?: boolean;
  /** Sin nada que hacer todavía (ej. el extracto sin movimientos): deshabilitado sin girar el ícono como `cargando`. */
  deshabilitado?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={etiqueta} onClick={onClick} disabled={cargando || deshabilitado} className={cn(cargando && "[&_svg]:animate-spin")}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{etiqueta}</TooltipContent>
    </Tooltip>
  );
}
