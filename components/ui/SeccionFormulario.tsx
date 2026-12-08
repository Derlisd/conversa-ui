import type { ReactNode } from "react";
import { cn } from "./cn";

interface Props {
  titulo: ReactNode;
  /** Ícono de lucide, decorativo. */
  icono?: ReactNode;
  descripcion?: ReactNode;
  /** Acción a la derecha del título (ej. "Agregar ítem"). */
  accion?: ReactNode;
  children: ReactNode;
  /** Ancho mínimo de cada campo en la grilla (por defecto 14rem). */
  minCampo?: string;
  className?: string;
}

/**
 * Sección de un formulario: tarjeta con borde fino y título eyebrow; los campos van en
 * una grilla que se acomoda por el ancho del contenedor (nunca por el de la ventana).
 */
export function SeccionFormulario({ titulo, icono, descripcion, accion, children, minCampo = "14rem", className }: Props) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-4", className)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase [&_svg]:size-4 [&_svg]:text-primary">
            {icono}
            {titulo}
          </h2>
          {descripcion && <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>}
        </div>
        {accion}
      </header>
      <div className="grid items-start gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCampo}), 1fr))` }}>
        {children}
      </div>
    </section>
  );
}
