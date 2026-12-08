"use client";

import { ErrorState } from "@/components/ui";

/**
 * Una pantalla del panel no pudo leer sus datos (la API cayó, devolvió 500, o no hay red). Sin esto la persona veía la
 * pantalla cruda de Next, sin una palabra y sin el botón Salir. Va DENTRO del layout del panel: la cabecera con "Salir" queda.
 *
 * Dice QUÉ pasó con palabras fijas: nunca el mensaje del error, que podría llevar rutas o cuerpos de la API. Y no dice "no
 * tenés nada": una pantalla que no pudo leer no es una pantalla vacía, y leerla como vacía (sin canales, sin llaves) sería mentir.
 */
export default function ErrorPanel({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      como="h1"
      error={null}
      titulo="No pudimos leer los datos de tu empresa"
      descripcion="Esto NO significa que no tengas nada configurado: significa que no pudimos mirarlo. Probá de nuevo en un momento."
      etiquetaReintentar="Probar de nuevo"
      onReintentar={reset}
      className="py-16"
    />
  );
}
