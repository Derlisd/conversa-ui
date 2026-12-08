"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

interface Props {
  children: ReactNode;
  /** Texto mientras la acción está pendiente. */
  enCurso: string;
  className?: string;
}

/**
 * El botón de envío de un `<form action>`: queda deshabilitado mientras la acción está pendiente (`useFormStatus`), para que un
 * doble clic no mande dos veces. Tiene que ir DENTRO del formulario.
 */
export function BotonEnviar({ children, enCurso, className }: Props) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={className}>
      {pending ? enCurso : children}
    </Button>
  );
}
