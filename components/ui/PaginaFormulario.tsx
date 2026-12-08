"use client"

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "./cn";
import { Button } from "./button";

interface Props {
  titulo: ReactNode;
  /** Migas o el nombre del módulo, arriba del título. */
  eyebrow?: ReactNode;
  descripcion?: ReactNode;
  /** Volver (flecha a la izquierda del título). */
  onVolver?: () => void;
  etiquetaVolver: string;
  /** Acciones del encabezado; la principal va última. En celular quedan fijas abajo. */
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Página de un formulario de carga: encabezado con volver, título y acciones, y las
 * secciones debajo. En pantallas angostas las acciones quedan fijas al pie, siempre a mano.
 */
export function PaginaFormulario({ titulo, eyebrow, descripcion, onVolver, etiquetaVolver, acciones, children, className }: Props) {
  return (
    // Margen propio (como las pantallas de listado) y aire arriba: el formulario no arranca pegado al borde.
    <div className={cn("@container flex flex-col gap-4 px-3 pt-5 pb-24 sm:px-5 @min-[40rem]:pb-8", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          {onVolver && (
            <Button variant="ghost" size="icon" aria-label={etiquetaVolver} onClick={onVolver} className="-ms-2 mt-0.5">
              <ArrowLeft aria-hidden />
            </Button>
          )}
          <div className="min-w-0">
            {eyebrow && <div className="font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">{eyebrow}</div>}
            <h1 className="font-display text-xl font-semibold text-ink">{titulo}</h1>
            {descripcion && <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p>}
          </div>
        </div>
        {acciones && (
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex justify-end gap-2 border-t border-line bg-surface px-3 py-2 @min-[40rem]:static @min-[40rem]:border-0 @min-[40rem]:bg-transparent @min-[40rem]:p-0 md:bottom-0">
            {acciones}
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
