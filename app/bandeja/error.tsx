"use client";

import { ErrorState } from "@/components/ui";
import { BotonSalir } from "./_componentes/salir";

/** No se pudo saber quién entra ni en qué modo está la bandeja. Palabras fijas: el error podría llevar rutas o cuerpos de la API. */
export default function ErrorBandeja({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center">
      <ErrorState
        como="h1"
        error={null}
        titulo="No pudimos abrir la bandeja"
        descripcion="Tus conversaciones siguen ahí: no pudimos leerlas. Probá de nuevo en un momento."
        onReintentar={retry}
      />
      <BotonSalir conTexto />
    </main>
  );
}
