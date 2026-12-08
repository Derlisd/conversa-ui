"use client"

import * as React from "react"
import { cn } from "./cn"
import { usePropsCampo } from "./campoContexto"

function Input({ className, type, ...resto }: React.ComponentProps<"input">) {
  // Dentro de un <Campo>: id y aria-* del campo.
  const props = usePropsCampo(resto)
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // Anatomía del estándar de formularios (docs/superpowers/plans/2026-10-09-estandar-formularios.md).
        "h-10 pointer-coarse:h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-1 text-sm text-ink transition-[color,box-shadow,border-color] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
        "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15",
        "aria-invalid:border-bad aria-invalid:ring-2 aria-invalid:ring-bad/15",
        className
      )}
      {...props}
    />
  )
}

export { Input }
