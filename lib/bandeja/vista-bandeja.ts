/** «Lista» o «Tablero», recordado por persona en este navegador. */
import { useSyncExternalStore } from "react";
import { usuarioActual } from "./persona";

export type VistaBandeja = "lista" | "tablero";

const clave = () => ["bandeja:ver", usuarioActual()].filter(Boolean).join(":");
const oyentes = new Set<() => void>();

export function leerVistaBandeja(): VistaBandeja {
  try {
    return localStorage.getItem(clave()) === "tablero" ? "tablero" : "lista";
  } catch {
    // Con el almacenamiento bloqueado queda la de siempre.
    return "lista";
  }
}

export function recordarVistaBandeja(v: VistaBandeja): void {
  try {
    localStorage.setItem(clave(), v);
  } catch {
    // No se recuerda: la URL igual la lleva.
  }
  oyentes.forEach((f) => f());
}

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}

export const useVistaRecordada = (): VistaBandeja => useSyncExternalStore(suscribir, leerVistaBandeja, () => "lista");
