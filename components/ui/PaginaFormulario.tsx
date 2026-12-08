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
  /** Acciones del encabezado; la principal va última. En celular (< md) quedan fijas abajo, al borde de la pantalla: el marco no tiene barra inferior. */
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
    // Sin margen propio: el `<main>` del marco ya da el aire (px y py). `pb-24` deja lugar a la barra fija del celular.
    <div className={cn("flex flex-col gap-4 pb-24 md:pb-0", className)}>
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
          <div className="fixed inset-x-0 bottom-0 z-30 flex justify-end gap-2 border-t border-line bg-surface px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
            {acciones}
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
