import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/componentes/cargando";
import { AnunciarPersona, FormularioSalir } from "@/app/entrar/salir";
import { personaDe } from "@/lib/bandeja/persona-servidor";
import { leerSesion } from "@/lib/sesion";
import { cambiosPorDecidir } from "@/lib/panel";
import { hayRecordatorios } from "@/lib/seguimiento-servidor";
import { MarcoApp } from "@/components/shell/marco-app";
import { Button } from "@/components/ui";
import { LogOut } from "lucide-react";
import { AvisosDelBotEnElPanel } from "@/componentes/avisos-del-bot";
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
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  return (
    <>
      <AnunciarPersona persona={personaDe(sesion)} />
      <AvisosDelBotEnElPanel persona={personaDe(sesion)} />
      {children}
    </>
  );
}

/** Lo que dice la pestaña y quien comparte el enlace: el panel de la empresa, no la consola del operador del layout raíz (cada pantalla pone su `title`). */
export const metadata = { description: "El panel de tu empresa en Novasis Conecta: canales, consumo, llaves de API, hosts permitidos y webhooks." };

/**
 * El riel decide si ofrece «Recordatorios» preguntándole a la API (404 = versión sin ellos). Sin sesión no pregunta: el marco
 * se dibuja igual y `ExigirSesion` manda a entrar.
 */
async function RielConRecordatorios() {
  const [con, cambios] = (await leerSesion()) ? await Promise.all([hayRecordatorios(), cambiosPorDecidir()]) : [true, 0];
  return <RielDelPanel sinRecordatorios={!con} cambiosDelBot={cambios} />;
}

export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    <MarcoApp
      area="Panel de tu empresa"
      navegacion={
        /* `usePathname()` pide un Suspense (como el riel de la consola); el fallback es la misma navegación sin la sección marcada. */
        <Suspense fallback={<RielDelPanelVacio />}>
          <RielConRecordatorios />
        </Suspense>
      }
      acciones={
        <FormularioSalir>
          <Button type="submit" variant="outline" size="sm">
            <LogOut aria-hidden />
            Salir
          </Button>
        </FormularioSalir>
      }
    >
      <Suspense fallback={<Cargando sinJs="Este panel necesita JavaScript para mostrar tus datos. Activalo en el navegador y recargá la página." />}>
        <ExigirSesion>{children}</ExigirSesion>
      </Suspense>
    </MarcoApp>
  );
}
