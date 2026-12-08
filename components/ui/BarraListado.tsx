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
  busqueda?: {
    valor: string;
    onCambiar: (v: string) => void;
    placeholder: string;
    etiqueta: string;
    /** Sin JavaScript la búsqueda es un GET a `accion`; `ocultos` lleva el resto del estado (orden, tamaño, filtros) para no perderlo. */
    formulario?: { accion: string; ocultos: [string, string][] };
  };
  /** Filtros como `<select>` reales, sólo para quien no tiene JavaScript (van en un `<noscript>` dentro del formulario de búsqueda). */
  filtrosSinJs?: { nombre: string; etiqueta: string; valor?: string; opciones: { valor: string; etiqueta: string }[] }[];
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
export function BarraListado({ busqueda, filtrosSinJs, periodos, aviso, filtros, filtrosActivos = 0, onLimpiar, filtrosAnchos = false, extra, conteo, acciones }: BarraListadoProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {busqueda && <CampoBusqueda busqueda={busqueda} filtrosSinJs={filtrosSinJs} />}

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

function CampoBusqueda({ busqueda, filtrosSinJs }: { busqueda: NonNullable<BarraListadoProps["busqueda"]> } & Pick<BarraListadoProps, "filtrosSinJs">) {
  const caja = (
      <div className="relative min-w-[14rem] flex-1 @min-[640px]:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          name="q"
          autoComplete="off"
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
  );
  const formulario = busqueda.formulario;
  if (!formulario) return caja;
  const propios = new Set((filtrosSinJs ?? []).map((f) => f.nombre));
  return (
    <form action={formulario.accion} method="get" onSubmit={(e) => e.preventDefault()} role="search" className="flex flex-wrap items-center gap-2">
      {caja}
      {formulario.ocultos
        .filter(([k]) => !propios.has(k))
        .map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      {filtrosSinJs && (
        <noscript>
          {filtrosSinJs.map((f) => (
            <label key={f.nombre} className="me-2 inline-flex items-center gap-1 text-xs">
              {f.etiqueta}
              <select name={f.nombre} defaultValue={f.valor ?? ""} className="h-8 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                <option value="">Todos</option>
                {f.opciones.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </noscript>
      )}
      <button type="submit" className="sr-only focus:not-sr-only focus:rounded focus:border focus:px-2 focus:py-1 focus:text-xs">
        Aplicar búsqueda
      </button>
    </form>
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
