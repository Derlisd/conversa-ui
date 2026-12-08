"use client"

import { useId, type ReactNode } from "react";
import { cn } from "./cn";
import { Label } from "./label";
import { CampoCtx } from "./campoContexto";

interface Props {
  etiqueta: ReactNode;
  children: ReactNode;
  /** Texto de ayuda debajo (con un ejemplo, si el campo no es obvio). */
  ayuda?: ReactNode;
  /** Mensaje de error: marca el control como inválido. */
  error?: ReactNode;
  requerido?: boolean;
  /** Ocupa todo el ancho de la grilla de la sección. */
  ancho?: boolean;
  /** id del control (si no, se genera). */
  id?: string;
  className?: string;
}

/**
 * Un campo de formulario del estándar: etiqueta arriba (eyebrow), el control, y la ayuda
 * o el error debajo. Conecta solo el id y los aria-* con el control del kit que tenga
 * adentro (Input, Textarea, SelectTrigger, Combobox, CampoMonto).
 */
export function Campo({ etiqueta, children, ayuda, error, requerido = false, ancho = false, id: idPropio, className }: Props) {
  const generado = useId();
  const id = idPropio ?? generado;
  const idAyuda = ayuda ? `${id}-ayuda` : undefined;
  const idError = error ? `${id}-error` : undefined;
  const describedBy = [idError, idAyuda].filter(Boolean).join(" ") || undefined;
  return (
    <CampoCtx.Provider value={{ id, describedBy, invalido: !!error, requerido }}>
      <div data-campo="" className={cn("flex min-w-0 flex-col gap-1.5", ancho && "col-span-full", className)}>
        <Label htmlFor={id}>
          {etiqueta}
          {requerido && (
            <span aria-hidden className="text-bad-ink">
              *
            </span>
          )}
        </Label>
        {children}
        {error && (
          <p id={idError} role="alert" className="text-xs text-bad-ink">
            {error}
          </p>
        )}
        {ayuda && (
          <p id={idAyuda} className="text-xs text-muted-foreground">
            {ayuda}
          </p>
        )}
      </div>
    </CampoCtx.Provider>
  );
}
