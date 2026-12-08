import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";

/**
 * Sólo atiende al `notFound()` que lance una pantalla de este grupo (una URL inexistente sigue dando el 404 por defecto de
 * Next). Dicho en castellano y con una salida: la pantalla de inicio del panel. Nunca 403: lo que no se puede ver, no existe.
 */
export default function NoEncontrado() {
  return (
    <PantallaMensaje icono={<SearchX />} titulo="No encontramos eso" descripcion="Lo que buscás no existe en tu empresa.">
      <Button asChild>
        <Link href="/mi-empresa">Ir al panel de tu empresa</Link>
      </Button>
    </PantallaMensaje>
  );
}
