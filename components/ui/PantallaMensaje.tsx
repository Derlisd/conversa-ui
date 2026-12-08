import type { ReactNode } from "react";
import { cn } from "./cn";
import { CLASES_TONO, type Tono } from "./tonos";

interface Props {
  /** Ícono de lucide (decorativo). */
  icono: ReactNode;
  titulo: ReactNode;
  descripcion?: ReactNode;
  /** Botones o enlaces de salida (`Button`, o `Button asChild` con un `Link`). */
  children?: ReactNode;
  tono?: Tono;
  /** "alert" cuando es un error que apareció solo. */
  role?: "alert" | "status";
  /** Pantalla entera (404 de la app, sin acceso) o solo el cuerpo (dentro del marco). */
  completa?: boolean;
  className?: string;
}

/**
 * Pantalla de un solo mensaje: «No encontramos eso», «Sin acceso», un error de lectura. El título es el h1 de la pantalla.
 * Con `completa` ocupa todo el alto (fuera de cualquier marco); sin ella, vive dentro del contenido de un marco.
 */
export function PantallaMensaje({ icono, titulo, descripcion, children, tono = "neutro", role, completa = false, className }: Props) {
  return (
    <div role={role} className={cn("flex flex-col items-center justify-center gap-4 px-4 py-12 text-center", completa && "min-h-dvh", className)}>
      <div className={cn("grid size-12 place-items-center rounded-xl [&_svg]:size-6", CLASES_TONO[tono])} aria-hidden>
        {icono}
      </div>
      <div className="max-w-md">
        <h1 className="font-display text-xl font-semibold text-ink">{titulo}</h1>
        {descripcion && <p className="mt-2 text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}
