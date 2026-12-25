"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Para quién se dibujó esta pantalla. Sin proveedor no es de nadie, y el servidor no deja guardar. */
const Persona = createContext("");

export const usePersona = (): string => useContext(Persona);

export function ProveedorPersona({ persona, children }: { persona: string; children: ReactNode }) {
  return <Persona value={persona}>{children}</Persona>;
}
