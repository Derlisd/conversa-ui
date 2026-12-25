import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/componentes/cargando";
import { leerSesion } from "@/lib/sesion";

/** La bandeja no usa el marco del panel: ocupa toda la pantalla. Que la persona pueda estar acá lo decide la página con la API. */
export const metadata: Metadata = {
  title: "Bandeja — Novasis Conecta",
  description: "Las conversaciones de tu empresa en Novasis Conecta.",
  // Los adjuntos y los enlaces de los clientes son de otros sitios: ninguno recibe desde qué conversación se abren.
  referrer: "same-origin",
};

/** El teclado del teléfono achica la página en vez de taparla: el redactor queda siempre a la vista. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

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
