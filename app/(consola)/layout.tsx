import { redirect } from "next/navigation";
import { Suspense } from "react";
import { leerSesion } from "@/lib/sesion";
import estilos from "./consola.module.css";
import { Riel } from "./riel";

/**
 * R8, la red de abajo del proxy: `proxy.ts` sólo mira que la cookie exista; si
 * existe pero el token ya venció (o no tiene la forma de un JWT), la que decide
 * es `leerSesion()`, y sin sesión utilizable se va a `/entrar`. Sin esto, la
 * persona vería pantallas que preguntan a la API y reciben 404 en todo.
 *
 * Va en un `Suspense` porque leer la cookie es dato dinámico (`cacheComponents`):
 * el riel y el marco quedan en la parte estática.
 */
async function ExigirSesion({ children }: { children: React.ReactNode }) {
  if (!(await leerSesion())) redirect("/entrar");
  return children;
}

/**
 * Ruling P2-H: el lienzo mientras la sesión se resuelve.
 *
 * El `Suspense` de abajo sólo se resuelve con JavaScript: el HTML trae el
 * contenido en un bloque oculto y es un `<script>` inline el que lo cambia por
 * el `fallback`. Sin JS (o antes de que cargue) lo único que se ve es esto, así
 * que tiene que decir algo cierto en ambos casos:
 *   - con JS, "Cargando…" dura un instante y se reemplaza antes de que la pista
 *     aparezca (la pista nace oculta y se muestra a los 3 s, sólo con CSS);
 *   - sin JS, a los 3 s aparece la pista que dice por qué el lienzo no se llena.
 *
 * No es un `<noscript>` a propósito: Chromium con JS apagado por CDP (lo que usa
 * Playwright) no lo renderiza, y un arreglo que no se puede verificar no es uno.
 * La pista por CSS se ve igual en los dos.
 */
function Cargando() {
  return (
    <div role="status">
      <p className={estilos.cargando}>Cargando…</p>
      <p className={estilos.pista}>
        ¿No termina de cargar? Esta consola necesita JavaScript para mostrar las pantallas. Activalo en el navegador y
        recargá la página.
      </p>
    </div>
  );
}

export default function LayoutConsola({ children }: { children: React.ReactNode }) {
  return (
    <div className={estilos.marco}>
      <Riel />
      <main className={estilos.lienzo}>
        <Suspense fallback={<Cargando />}>
          <ExigirSesion>{children}</ExigirSesion>
        </Suspense>
      </main>
    </div>
  );
}
