import Link from "next/link";
import estilos from "./panel.module.css";

/**
 * Sólo atiende al `notFound()` que lance una pantalla de este grupo (una URL inexistente sigue dando el 404 por defecto de
 * Next). Dicho en castellano y con una salida: la pantalla de inicio del panel. Nunca 403: lo que no se puede ver, no existe.
 */
export default function NoEncontrado() {
  return (
    <div className={estilos.falla}>
      <h1 className={estilos.titulo}>No encontramos eso</h1>
      <p>Lo que buscás no existe en tu empresa.</p>
      <Link href="/mi-empresa" className={estilos.reintentar}>
        Ir al panel de tu empresa
      </Link>
    </div>
  );
}
