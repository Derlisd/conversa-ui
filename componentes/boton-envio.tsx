"use client";

import { useFormStatus } from "react-dom";

/**
 * El botón de envío de un `<form action>`: queda deshabilitado mientras la acción está pendiente (`useFormStatus`), para que un
 * doble clic no mande dos veces (dos llaves donde se quiso una). Tiene que ir DENTRO del formulario.
 */
export function BotonEnvio({ children, enCurso, className }: { children: React.ReactNode; enCurso: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? enCurso : children}
    </button>
  );
}
