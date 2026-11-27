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

export default function LayoutConsola({ children }: { children: React.ReactNode }) {
  return (
    <div className={estilos.marco}>
      <Riel />
      <main className={estilos.lienzo}>
        <Suspense fallback={null}>
          <ExigirSesion>{children}</ExigirSesion>
        </Suspense>
      </main>
    </div>
  );
}
