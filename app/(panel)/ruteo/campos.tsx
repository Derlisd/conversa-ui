"use client";

import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/components/ui";
import { usePropsCampo } from "@/components/ui/campoContexto";

/** Un `<select>` nativo con el aspecto del kit: viaja en el `FormData` y anda antes de hidratar. */
export function Seleccion({ className, children, ...crudo }: SelectHTMLAttributes<HTMLSelectElement>) {
  // Dentro de un `Campo`: su id y aria-* (la etiqueta queda asociada).
  const resto = usePropsCampo(crudo);
  return (
    <select
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15 disabled:opacity-60",
        className,
      )}
      {...resto}
    >
      {children}
    </select>
  );
}

/** Una casilla con su explicación debajo. */
export function Casilla({ nombre, etiqueta, ayuda, defecto, deshabilitada, onCambio }: { nombre: string; etiqueta: ReactNode; ayuda?: ReactNode; defecto: boolean; deshabilitada?: boolean; onCambio?: (marcada: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={nombre} defaultChecked={defecto} disabled={deshabilitada} onChange={onCambio && ((e) => onCambio(e.target.checked))} className="mt-1 size-4 accent-[var(--primary)]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium text-ink">{etiqueta}</span>
        {ayuda ? <span className="text-xs text-muted-foreground">{ayuda}</span> : null}
      </span>
    </label>
  );
}
