import Link from "next/link";
import estilos from "./consola.module.css";

/**
 * Un recurso que no existe —o que el operador no puede ver, que para la consola
 * es lo mismo— se dice en castellano y con una salida. Nunca 403: lo que no se
 * puede ver, no existe.
 */
export default function NoEncontrado() {
  return (
    <div className={estilos.falla}>
      <h1>No encontramos eso</h1>
      <p>Esa página o esa empresa no existe.</p>
      <Link href="/empresas" className={estilos.reintentar}>
        Ir a Empresas
      </Link>
    </div>
  );
}
