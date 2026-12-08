import { Suspense } from "react";
import { leerRol } from "@/lib/ruteo";
import { PestanasDeRuteo } from "./pestanas";

/** Las pestañas según el rol (leído una vez de la API): el AGENTE no ve Configuración, Vendedores ni Equipos, que son del ADMIN. */
async function Pestanas() {
  return <PestanasDeRuteo esAgente={(await leerRol()) === "AGENTE"} />;
}

/** El marco de las pantallas de ruteo: las pestañas arriba y la pantalla debajo. */
export default function LayoutRuteo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={<div className="h-10 border-b border-line" />}>
        <Pestanas />
      </Suspense>
      {children}
    </div>
  );
}
