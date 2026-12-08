"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Corre `fn` cuando la pantalla se OCULTA (Next la deja viva en un `<Activity>` al navegar a otra sección) o se desmonta.
 * Sirve para soltar lo que no debe sobrevivir a una salida: un secreto que se muestra una sola vez, una credencial a medio
 * tipear. Sin esto, al volver con «Atrás» el estado oculto reaparece intacto.
 *
 * Montalo en el componente que existe desde el principio, NO en el que aparece cuando llega el secreto. El desmontaje simulado
 * de StrictMode (dev) se ignora: `fn` corre sólo si, terminada la tarea, el componente sigue sin estar montado.
 * `fn` se lee del último render (ref), así que no hace falta memoizarla.
 */
export function useAlOcultarse(fn: () => void): void {
  const ultima = useRef(fn);
  useLayoutEffect(() => {
    ultima.current = fn;
  });
  const vivo = useRef(false);
  useLayoutEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      // En desarrollo StrictMode simula un desmontaje y vuelve a montar en el acto: si al terminar la tarea sigue vivo, era eso
      // (no una salida real) y no se corre nada; si no, la pantalla se ocultó o se desmontó de verdad.
      queueMicrotask(() => {
        if (!vivo.current) ultima.current();
      });
    };
  }, []);
}

/**
 * Devuelve un número que cambia cada vez que la pantalla se oculta. Usalo de `key` del formulario (o del componente que
 * guarda el secreto): remontarlo descarta su estado y vacía sus campos no controlados.
 */
export function useRemontarAlOcultarse(): number {
  const [ronda, setRonda] = useState(0);
  useAlOcultarse(() => setRonda((r) => r + 1));
  return ronda;
}
