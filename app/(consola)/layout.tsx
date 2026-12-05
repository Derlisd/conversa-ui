import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/componentes/cargando";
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
        <Suspense fallback={<Cargando sinJs="Esta consola necesita JavaScript para mostrar las pantallas. Activalo en el navegador y recargá la página." />}>
          <ExigirSesion>{children}</ExigirSesion>
        </Suspense>
      </main>
    </div>
  );
}
