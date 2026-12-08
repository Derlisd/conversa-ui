"use client";

import { useActionState, useSyncExternalStore } from "react";
import { BotonEnviar } from "@/components/ui";
import type { EstadoAccion } from "@/lib/formulario";

/**
 * La acción de una fila ANTES de hidratar: un `<details>` con un `<form action>` que nombra la consecuencia. Sin JavaScript
 * (o si se confirma antes de que cargue) el envío es un POST real a la Server Action. `accion` llega ya con el id bound
 * (`revocarLlaveAction.bind(null, id)`), igual que el `ConfirmarAccion` de los hosts. Ya hidratado, `useHidratado()` pasa a
 * `true` y la fila muestra el botón que abre el diálogo.
 */
export function ConfirmarSinJs({
  etiqueta,
  consecuencia,
  confirmar,
  enCurso,
  accion,
}: {
  etiqueta: string;
  consecuencia: string;
  confirmar: string;
  enCurso: string;
  accion: (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
}) {
  const [, enviar] = useActionState<EstadoAccion, FormData>(accion, {});
  return (
    <details className="text-left whitespace-normal">
      <summary className="cursor-pointer text-sm font-medium text-ink">{etiqueta}</summary>
      <form action={enviar} className="mt-2 flex flex-col items-start gap-2">
        <p className="text-xs text-muted-foreground">{consecuencia}</p>
        <BotonEnviar enCurso={enCurso}>{confirmar}</BotonEnviar>
      </form>
    </details>
  );
}

/** `false` en el HTML del servidor y en el primer render del cliente (para que coincidan); `true` apenas hidrata. */
export function useHidratado(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
