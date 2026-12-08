"use client"

import { createContext, useContext } from "react";

/** Lo que un `Campo` le pasa a su control: id (para la etiqueta) y la ayuda/error que lo describen. */
export interface ContextoCampo {
  id: string;
  describedBy?: string;
  invalido: boolean;
  requerido: boolean;
}

export const CampoCtx = createContext<ContextoCampo | null>(null);

/**
 * Props de accesibilidad para el control dentro de un `Campo` (id, aria-describedby,
 * aria-invalid, aria-required). Fuera de un Campo no agrega nada. Las props propias del
 * control ganan.
 */
export function usePropsCampo<P extends { id?: string; "aria-describedby"?: string; "aria-invalid"?: unknown; "aria-required"?: unknown }>(props: P): P {
  const c = useContext(CampoCtx);
  if (!c) return props;
  // Una prop pasada como `undefined` (ej. `id={id}` sin id) no pisa lo del Campo.
  const propias = Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) as P;
  return {
    id: c.id,
    "aria-describedby": c.describedBy,
    "aria-invalid": c.invalido || undefined,
    "aria-required": c.requerido || undefined,
    ...propias,
  };
}
