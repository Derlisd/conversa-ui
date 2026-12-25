"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type Accion<R extends unknown[], S> = (persona: string, ...resto: R) => S;
type Ligar = <L extends unknown[], R extends unknown[], S>(accion: Accion<[...L, ...R], S>, ligados: L) => (...resto: R) => S;

const ligarCon =
  (persona: string): Ligar =>
  (accion, ligados) =>
    (accion as (...args: unknown[]) => unknown).bind(null, persona, ...ligados) as never;

/** Lo mismo, pero con los mismos argumentos devuelve siempre la misma función. */
function ligarUnaVez(persona: string): Ligar {
  const hechas = new Map<unknown, Map<string, unknown>>();
  const ligar = ligarCon(persona);
  return (accion, ligados) => {
    const deEsta = hechas.get(accion) ?? new Map<string, unknown>();
    hechas.set(accion, deEsta);
    const clave = JSON.stringify(ligados);
    if (!deEsta.has(clave)) deEsta.set(clave, ligar(accion, ligados));
    return deEsta.get(clave) as never;
  };
}

/** Para quién se dibujó esta pantalla. Sin proveedor no es de nadie, y el servidor no deja guardar. */
const Persona = createContext<{ persona: string; ligar: Ligar }>({ persona: "", ligar: ligarCon("") });

export const usePersona = (): string => useContext(Persona).persona;

/**
 * La acción con la persona (y lo que haga falta, un id) ya ligada, para `useActionState`. NO usar `accion.bind(...)` en el mismo
 * componente que `useActionState`: si se envía antes de que la página termine de cargar, al volver React espera a lo ligado y dibuja de nuevo
 * el componente; con un `bind` nuevo en cada vuelta espera para siempre. Acá lo guarda el proveedor, que no se vuelve a dibujar.
 */
export function useAccionDeLaPersona<L extends (string | boolean)[], R extends unknown[], S>(accion: Accion<[...L, ...R], S>, ...ligados: L): (...resto: R) => S {
  return useContext(Persona).ligar<L, R, S>(accion, ligados);
}

/** Se monta con `key={persona}`: la persona no cambia mientras vive. */
export function ProveedorPersona({ persona, children }: { persona: string; children: ReactNode }) {
  const [valor] = useState(() => ({ persona, ligar: ligarUnaVez(persona) }));
  return <Persona value={valor}>{children}</Persona>;
}
