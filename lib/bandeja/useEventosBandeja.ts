"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { conectarEventos, type EstadoConexion, type OpcionesEventos } from "./eventos";

/** Los eventos en vivo de la bandeja mientras la pantalla está montada. Cambiar los callbacks no reconecta. */
export function useEventosBandeja(o: Pick<OpcionesEventos, "onEvento" | "onRecargar">): { estado: EstadoConexion; /** Empieza de cero: tras volver a entrar, o para traer la bandeja a esta pestaña. */ reconectar(): void } {
  const [estado, setEstado] = useState<EstadoConexion>("conectando");
  const [vez, setVez] = useState(0);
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
    [vez],
  );

  const reconectar = useCallback(() => setVez((v) => v + 1), []);
  return { estado, reconectar };
}
