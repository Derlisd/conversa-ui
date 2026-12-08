import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";

/**
 * Sólo atiende al `notFound()` que lanza una pantalla de este grupo (una URL inexistente de la consola
 * sigue dando el 404 por defecto de Next). Un recurso que no existe —o que el operador no puede ver, que para la consola
 * es lo mismo— se dice en castellano y con una salida. Nunca 403: lo que no se
 * puede ver, no existe.
 */
export default function NoEncontrado() {
  return (
    <PantallaMensaje icono={<SearchX />} titulo="No encontramos eso" descripcion="Lo que buscás no existe.">
      <Button asChild>
        <Link href="/empresas">Ir a Empresas</Link>
      </Button>
    </PantallaMensaje>
  );
}
