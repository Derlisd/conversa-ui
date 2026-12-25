import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/componentes/cargando";
import { leerSesion } from "@/lib/sesion";

/** La bandeja no usa el marco del panel: ocupa toda la pantalla. Que la persona pueda estar acá lo decide la página con la API. */
export const metadata = { title: "Bandeja — Novasis Conecta", description: "Las conversaciones de tu empresa en Novasis Conecta." };

async function ExigirSesion({ children }: { children: React.ReactNode }) {
  if (!(await leerSesion())) redirect("/entrar");
  return children;
}

export default function LayoutBandeja({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Cargando sinJs="La bandeja necesita JavaScript. Activalo en el navegador y recargá la página." />}>
      <ExigirSesion>{children}</ExigirSesion>
    </Suspense>
  );
}
