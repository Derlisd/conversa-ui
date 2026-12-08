import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";

/**
 * El 404 de **toda** la aplicación: la URL que no existe en ningún grupo de rutas.
 *
 * Los `not-found.tsx` de `(consola)` y `(panel)` sólo atienden al `notFound()` que lanza una pantalla **de su grupo**; una
 * URL inexistente no pertenece a ningún segmento, así que caía en el 404 de fábrica de Next —en inglés, sin salida y sin
 * marca— en un producto escrito entero en castellano. Lo vi con mis propios ojos en `/llaves/23` y en `/hoy/23`.
 *
 * Sirve a los **dos** públicos, así que no nombra ni la consola ni el panel y sale por `/`, que es la ruta que decide a
 * dónde va cada uno según quién sea (es un cambio de comportamiento de la consola del operador: deja de ver el 404 de
 * fábrica y pasa a ver éste, que es la razón escrita que pide la regla de no tocarla en silencio).
 */
export default function NoEncontrado() {
  return (
    <main>
      <PantallaMensaje completa icono={<SearchX />} titulo="No encontramos esa página" descripcion="La dirección que escribiste no existe. Puede estar mal copiada.">
        <Button asChild>
          <Link href="/">Volver al inicio</Link>
        </Button>
      </PantallaMensaje>
    </main>
  );
}
