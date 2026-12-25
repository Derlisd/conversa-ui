"use client";

import { useActionState } from "react";
import { BotonEnviar, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import type { EstadoAccion } from "@/lib/formulario";

/**
 * La acción de una fila ANTES de hidratar: un `<details>` con un `<form action>` que nombra la consecuencia. Sin JavaScript
 * (o si se confirma antes de que cargue) el envío es un POST real a la Server Action. `accion` llega ya con la persona y el id bound
 * (`revocarLlaveAction.bind(null, persona, id)`). Ya hidratado, `useHidratado()` pasa a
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
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(accion, {});
  return (
    <details className="text-left whitespace-normal">
      <summary className="cursor-pointer text-sm font-medium text-ink">{etiqueta}</summary>
      <form action={enviar} className="mt-2 flex flex-col items-start gap-2">
        {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
        <p className="text-xs text-muted-foreground">{consecuencia}</p>
        <BotonEnviar enCurso={enCurso}>{confirmar}</BotonEnviar>
      </form>
    </details>
  );
}

// Se re-exporta: lo usan las tablas junto a `ConfirmarSinJs`.
export { useHidratado } from "@/components/ui";
