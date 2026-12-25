import { useEffect, useRef } from "react";

/**
 * Para un diálogo abierto por estado: al cerrarse, el foco vuelve al control que lo abrió. Si ese control ya no está (o se va
 * después, cuando llega la relectura), `alPerder` elige dónde queda, para que no caiga en `body`.
 */
export function useVolverFoco(alPerder: () => void) {
  const origen = useRef<HTMLElement | null>(null);
  const devuelto = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!devuelto.current || devuelto.current.isConnected) return;
    devuelto.current = null;
    if (!document.activeElement || document.activeElement === document.body) alPerder();
  });
  return {
    anotar(desde: HTMLElement | null) {
      origen.current = desde;
      devuelto.current = null;
    },
    /** El `onCloseAutoFocus` del contenido del diálogo. */
    alCerrar(evento: Event) {
      evento.preventDefault();
      const desde = origen.current;
      if (!desde?.isConnected) return alPerder();
      desde.focus();
      devuelto.current = desde;
    },
  };
}
