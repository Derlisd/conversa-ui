"use client"

import * as React from "react"
import { cn } from "./cn"
import { Label as LabelPrimitive } from "radix-ui"

/**
 * Etiqueta de un campo. Por defecto, estilo "eyebrow" del estándar de formularios
 * (mono, chica, en mayúsculas). `variante="opcion"`: el texto de un checkbox o switch.
 */
function Label({
  className,
  variante = "campo",
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & { variante?: "campo" | "opcion" }) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 leading-none select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        variante === "campo" ? "font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase" : "text-sm text-ink",
        className
      )}
      {...props}
    />
  )
}

export { Label }
