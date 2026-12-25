"use client";

import { useState, useTransition } from "react";
import { useAlOcultarse } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import type { EstadoAccion } from "@/lib/formulario";
import { usePersona } from "./persona";

/**
 * El estado de "una acción sin vuelta sobre una fila de la lista" (revocar una llave, quitar un endpoint) detrás de un
 * `DialogoConfirmar`: qué fila se confirma, si el diálogo está abierto, el error que se queda DENTRO del diálogo y el resultado,
 * que se dice en una región viva (`region` es su ref de callback, `role="status"`) y recibe el foco: la fila puede desaparecer y el foco caería a
 * `<body>`. El foco lo pone `alCerrarFoco` (Radix `onCloseAutoFocus`): sólo cuando salió bien, y pisando el "devolver el foco al
 * botón que abrió el diálogo". Si se cancela, el foco vuelve al botón como siempre.
 * `accion` recibe primero para quién se dibujó la pantalla (`usePersona`). `bloqueado`: el error solo se arregla recargando.
 */
export function useConfirmarFila<T extends { id: string }>(accion: (persona: string, id: string) => Promise<EstadoAccion>, textoPorDefecto: string) {
  const persona = usePersona();
  // `fila` se queda después de cerrar: el diálogo la sigue nombrando mientras se anima la salida.
  const [fila, setFila] = useState<T | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<EstadoAccion>({});
  const [resultado, setResultado] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  // El elemento de la región, en estado: es un ref de callback (`ref={c.region}`) y el foco lo lee al cerrarse el diálogo.
  const [regionEl, region] = useState<HTMLDivElement | null>(null);
  const [enfocarResultado, setEnfocarResultado] = useState(false);
  // El aviso («Revocaste la llave…») no debe reaparecer al volver con «Atrás» a la pantalla que quedó oculta.
  useAlOcultarse(() => {
    setResultado(null);
    setError({});
    setAbierto(false);
  });

  const abrir = (f: T) => {
    setError({});
    setFila(f);
    setAbierto(true);
  };
  const cerrar = () => {
    setAbierto(false);
    setError({});
  };
  const confirmar = () => {
    if (!fila) return;
    const id = fila.id;
    iniciar(async () => {
      const r = await accion(persona, id);
      if (r.error) {
        setError(r);
        return;
      }
      setEnfocarResultado(true);
      setAbierto(false);
      setResultado(r.hecho ?? textoPorDefecto);
    });
  };
  const alCerrarFoco = (e: Event) => {
    if (!enfocarResultado) return;
    setEnfocarResultado(false);
    e.preventDefault();
    regionEl?.focus();
  };

  return { fila, abierto, error: error.error && <TextoDeError estado={error} />, bloqueado: error.recargar, resultado, enviando, region, abrir, cerrar, confirmar, alCerrarFoco };
}
