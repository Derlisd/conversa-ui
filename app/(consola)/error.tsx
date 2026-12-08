"use client";

import { ErrorState } from "@/components/ui";

/**
 * Una pantalla de la consola no pudo leer sus datos (la API cayó, devolvió 500,
 * o no hay red). Dice QUÉ pasó con palabras fijas: nunca el mensaje del error,
 * que podría llevar rutas o cuerpos de la API (Global Constraint de secretos).
 * Lo contrario —una pantalla sin alertas porque no se pudieron leer— se lee
 * como "todo bien", que es el peor fallo de una consola de alertas.
 */
export default function ErrorConsola({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      como="h1"
      error={null}
      titulo="No pudimos leer los datos"
      descripcion="Esto NO significa que no haya problemas: significa que no pudimos mirarlos. Probá de nuevo en un momento."
      etiquetaReintentar="Probar de nuevo"
      onReintentar={reset}
      className="py-16"
    />
  );
}
