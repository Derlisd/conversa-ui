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
 * el `fallback`. Sin JS lo único que se ve es esto, así que tiene que decir algo
 * cierto en ambos casos:
 *   - con JS, "Cargando…" dura un instante y se reemplaza;
 *   - sin JS, el `<noscript>` esconde el "Cargando…" (mentira: nunca termina) y
 *     dice por qué el lienzo no se llena.
 * Verificado con `javaScriptEnabled: false`: el `<noscript>` se renderiza y se ve
 * (ojo: `getByText` no lo encuentra, `locator("noscript p")` sí).
 * Nada por temporizador: una pista a los N segundos también le aparecería a
 * quien tiene JS y carga lento, y le mentiría.
 */
function Cargando() {
  return (
    <div role="status">
      <p className={`${estilos.cargando} ${estilos.soloConJs}`}>Cargando…</p>
      <noscript>
        <style>{`.${estilos.soloConJs}{display:none}`}</style>
        <p className={estilos.sinJs}>
          Esta consola necesita JavaScript para mostrar las pantallas. Activalo en el navegador y recargá la página.
        </p>
      </noscript>
    </div>
  );
}

export default function LayoutConsola({ children }: { children: React.ReactNode }) {
  return (
    <div className={estilos.marco}>
      {/* `usePathname()` en una ruta con segmento dinámico (`/empresas/[tenantId]/...`) pide un Suspense
          o el build falla (`blocking-prerender-client-hook`; `next dev` no lo avisa). El fallback es el
          mismo riel vacío: no salta el marco. */}
      <Suspense fallback={<nav className={estilos.riel} aria-label="Secciones" />}>
        <Riel />
      </Suspense>
      <main className={estilos.lienzo}>
        <Suspense fallback={<Cargando />}>
          <ExigirSesion>{children}</ExigirSesion>
        </Suspense>
      </main>
    </div>
  );
}
