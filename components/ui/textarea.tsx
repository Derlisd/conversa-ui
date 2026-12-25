"use client"

import * as React from "react"
import { cn } from "./cn"
import { usePropsCampo } from "./campoContexto"
import { useHidratado } from "./useHidratado"

function Textarea({ className, ...resto }: React.ComponentProps<"textarea">) {
  const props = usePropsCampo(resto)
  // Con un texto ya guardado, React lo repone al terminar de cargar la página y pisaría lo escrito antes: hasta ahí es solo lectura.
  const cargando = !useHidratado() && Boolean(props.value ?? props.defaultValue)
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink transition-[color,box-shadow,border-color] outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-bad aria-invalid:ring-2 aria-invalid:ring-bad/15",
        className
      )}
      {...props}
      readOnly={props.readOnly || cargando}
    />
  )
}

export { Textarea }
