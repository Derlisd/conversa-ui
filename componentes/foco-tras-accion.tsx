"use client";

import { useEffect, useRef } from "react";

/**
 * A dónde va el foco cuando una acción destructiva (quitar, revocar) sale bien. Antes caía a `<body>`: quien navega con teclado
 * perdía el lugar en una lista larga, y el lector de pantalla no sabía qué había pasado. Mismo mecanismo que `SecretoUnaVez`:
 * `tabIndex={-1}` en lo que recibe el foco y `focus()` en un `useEffect`. Y lo que se enfoca es lo MISMO que se anuncia
 * (`role="status"`), para que el foco y el lector cuenten la misma historia.
 *
 * Dos casos, según si la ficha sobrevive a la acción:
 *   - sobrevive (una llave revocada queda en la lista): `ConfirmarAccion` enfoca su propio resultado;
 *   - desaparece (un host o un webhook quitado): el componente ya no está para enfocar nada, así que el foco va a una región
 *     que NO se va con la acción, `RegionDeResultado`, que la página pone alrededor de lo que cambia (la política de hosts, el
 *     recuento de webhooks).
 *
 * `RegionDeResultado` no puede enfocarse "cada vez que cambia": también cambia cuando se AGREGA algo, y ahí el foco es de otro
 * (la caja del secreto). Por eso `ConfirmarAccion` deja una marca al enviar (`marcarAccion`) y la región sólo enfoca si la
 * marca está viva. La marca vence (un envío cuyo resultado nunca cambia la región no puede dejarla armada para la próxima).
 * Sin JavaScript no hay nada de esto: la página se recarga entera y el foco empieza arriba, como en cualquier navegación.
 */
const VIGENCIA_MS = 15_000;
let marca = 0;

export const marcarAccion = (ahora = Date.now()) => {
  marca = ahora;
};
export const soltarAccion = () => {
  marca = 0;
};
export const hayAccionPendiente = (ahora = Date.now()) => marca !== 0 && ahora - marca < VIGENCIA_MS;

/**
 * Una región viva que recibe el foco cuando `clave` cambia a raíz de una acción de `ConfirmarAccion`. `clave` es lo que la
 * página muestra adentro, en texto: la región se entera del cambio por ella (los hijos son de servidor).
 */
export function RegionDeResultado({ clave, children, className }: { clave: string; children: React.ReactNode; className?: string }) {
  const region = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (!hayAccionPendiente()) return;
    soltarAccion();
    region.current?.focus();
  }, [clave]);
  return (
    <div ref={region} role="status" tabIndex={-1} className={className}>
      {children}
    </div>
  );
}
