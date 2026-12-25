"use client";

import { useEffect, type ReactNode } from "react";
import { anunciarEntrada, salirDeTodas } from "@/lib/bandeja/persona";
import { salir as salirDeLaConsola } from "./acciones";

/** El botón de salir de las pantallas que no son la bandeja: si está abierta en otra pestaña, también se cierra ahí. */
export function FormularioSalir({ salir = salirDeLaConsola, className, children }: { salir?: () => Promise<void>; className?: string; children: ReactNode }) {
  return (
    <form action={() => salirDeTodas(salir)} className={className}>
      {children}
    </form>
  );
}

/** Le avisa a una bandeja abierta en otra pestaña quién está usando ahora el navegador, y con qué empresa. */
export function AnunciarPersona({ persona }: { persona: string }) {
  useEffect(() => anunciarEntrada(persona), [persona]);
  return null;
}
