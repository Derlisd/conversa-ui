"use client";

import estilos from "./consola.module.css";

/**
 * Una pantalla de la consola no pudo leer sus datos (la API cayó, devolvió 500,
 * o no hay red). Dice QUÉ pasó con palabras fijas: nunca el mensaje del error,
 * que podría llevar rutas o cuerpos de la API (Global Constraint de secretos).
 * Lo contrario —una pantalla sin alertas porque no se pudieron leer— se lee
 * como "todo bien", que es el peor fallo de una consola de alertas.
 */
export default function ErrorConsola({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className={estilos.falla}>
      <h1>No pudimos leer los datos</h1>
      <p>Esto NO significa que no haya problemas: significa que no pudimos mirarlos. Probá de nuevo en un momento.</p>
      <button type="button" onClick={reset} className={estilos.reintentar}>
        Probar de nuevo
      </button>
    </div>
  );
}
