import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/componentes/cargando";
import { salir } from "@/app/entrar/acciones";
import { leerSesion } from "@/lib/sesion";
import estilos from "./panel.module.css";
import { RielDelPanel, RielDelPanelVacio } from "./riel";

/**
 * R8, igual que el layout de la consola: `proxy.ts` sólo mira que la cookie exista; la que decide si el token
 * sirve es `leerSesion()`, y sin sesión utilizable se va a `/entrar`. Va en un `Suspense` porque leer la cookie
 * es dato dinámico (`cacheComponents`).
 *
 * Que la persona pueda estar acá (sea `ADMIN`) NO se decide en este layout: lo decide la API con un 403 que
 * `leerMiEmpresa` lleva a `/sin-acceso`. El JWT no lleva el rol a propósito (ruling P2-G).
 */
async function ExigirSesion({ children }: { children: React.ReactNode }) {
  if (!(await leerSesion())) redirect("/entrar");
  return children;
}

/** Lo que dice la pestaña y quien comparte el enlace: el panel de la empresa, no la consola del operador del layout raíz (cada pantalla pone su `title`). */
export const metadata = { description: "El panel de tu empresa en Conversa: canales, consumo, llaves de API, hosts permitidos y webhooks." };

export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className={estilos.marco}>
      <header className={estilos.cabecera}>
        <span className={estilos.marca} aria-hidden="true">
          C
        </span>
        {/* `usePathname()` pide un Suspense (como el riel de la consola); el fallback es el mismo riel sin la sección marcada. */}
        <Suspense fallback={<RielDelPanelVacio />}>
          <RielDelPanel />
        </Suspense>
        <form action={salir}>
          <button type="submit" className={estilos.salir}>
            Salir
          </button>
        </form>
      </header>
      <main className={estilos.lienzo}>
        <Suspense fallback={<Cargando sinJs="Este panel necesita JavaScript para mostrar tus datos. Activalo en el navegador y recargá la página." />}>
          <ExigirSesion>{children}</ExigirSesion>
        </Suspense>
      </main>
    </div>
  );
}
