"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";
import { useHidratado } from "./useHidratado";

interface Props extends Omit<ComponentProps<typeof Button>, "type" | "asChild"> {
  /** Texto mientras la acción está pendiente. */
  enCurso?: ReactNode;
}

/**
 * El botón de envío de un `<form action>`: queda deshabilitado mientras la acción está pendiente (`useFormStatus`), para que un
 * doble clic no mande dos veces. Tiene que ir DENTRO del formulario.
 *
 * También hasta que la página termina de cargar, y así tampoco se envía con Enter: Next (16.4.6, con `cacheComponents`) contesta un
 * envío hecho antes con la página sin su marco, o sea en blanco. Los datos se guardan, pero una llave recién creada no se llega a ver.
 */
export function BotonEnviar({ children, enCurso, disabled, ...resto }: Props) {
  const { pending } = useFormStatus();
  const hidratado = useHidratado();
  return (
    <Button {...resto} type="submit" disabled={disabled || pending || !hidratado}>
      {pending && enCurso ? enCurso : children}
    </Button>
  );
}
