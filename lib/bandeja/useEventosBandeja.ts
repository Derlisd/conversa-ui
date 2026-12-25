"use client";

import { useEffect, useRef, useState } from "react";
import { conectarEventos, type EstadoConexion, type OpcionesEventos } from "./eventos";

/** Los eventos en vivo de la bandeja mientras la pantalla está montada. Cambiar los callbacks no reconecta. */
export function useEventosBandeja(o: Pick<OpcionesEventos, "onEvento" | "onRecargar">): { estado: EstadoConexion } {
  const [estado, setEstado] = useState<EstadoConexion>("conectando");
  const actuales = useRef(o);

  useEffect(() => {
    actuales.current = o;
  });

  useEffect(
    () =>
      conectarEventos({
        onEvento: (e) => actuales.current.onEvento(e),
        onRecargar: () => actuales.current.onRecargar(),
        onEstado: setEstado,
      }),
    [],
  );

  return { estado };
}
