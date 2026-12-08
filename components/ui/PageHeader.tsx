import type { ReactNode } from "react";
import { cn } from "./cn";

interface Props {
  /** Texto chico arriba del título (módulo o sección), en mono y mayúsculas. */
  eyebrow?: ReactNode;
  titulo: ReactNode;
  descripcion?: ReactNode;
  /** Botones de la pantalla (la acción principal va última). */
  acciones?: ReactNode;
  className?: string;
  /** Para anclar tours guiados u otros enlaces a la cabecera. */
  id?: string;
}

/** Encabezado de toda pantalla: un solo h1, compacto para dejar lugar a los datos. */
export function PageHeader({ eyebrow, titulo, descripcion, acciones, className, id }: Props) {
  return (
    <header id={id} className={cn("@container flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0 flex-1 basis-64">
        {eyebrow && (
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</div>
        )}
        <h1 className="mt-1 font-display text-2xl leading-tight font-semibold tracking-tight text-ink">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </header>
  );
}
