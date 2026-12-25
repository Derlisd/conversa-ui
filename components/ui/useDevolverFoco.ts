"use client";

import { useState } from "react";

const enfocado = () => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null));

/**
 * Para diálogos abiertos por estado (sin `DialogTrigger`): Radix no sabe a quién devolverle el foco y lo deja en `body`.
 * Se anota quién lo tenía en el render que abre, antes de que nada de adentro (un `autoFocus`) se lo quede.
 * Devuelve el `onCloseAutoFocus` del contenido; si al cerrar el foco ya está en otra parte, no se toca.
 */
export function useDevolverFoco(abierto: boolean) {
  const [previo, setPrevio] = useState(() => ({ abierto, origen: abierto ? enfocado() : null }));
  if (previo.abierto !== abierto) setPrevio({ abierto, origen: abierto ? enfocado() : previo.origen });

  return (evento: Event) => {
    evento.preventDefault();
    const actual = document.activeElement;
    if (!actual || actual === document.body) previo.origen?.focus();
  };
}
