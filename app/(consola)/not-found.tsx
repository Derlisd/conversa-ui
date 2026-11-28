import Link from "next/link";
import estilos from "./consola.module.css";

/**
 * Sólo atiende al `notFound()` que lanza una pantalla de este grupo (una URL inexistente de la consola
 * sigue dando el 404 por defecto de Next). Un recurso que no existe —o que el operador no puede ver, que para la consola
 * es lo mismo— se dice en castellano y con una salida. Nunca 403: lo que no se
 * puede ver, no existe.
 */
export default function NoEncontrado() {
  return (
    <div className={estilos.falla}>
      <h1>No encontramos eso</h1>
      <p>Lo que buscás no existe.</p>
      <Link href="/empresas" className={estilos.reintentar}>
        Ir a Empresas
      </Link>
    </div>
  );
}
