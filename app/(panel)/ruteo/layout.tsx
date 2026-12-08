import { Suspense } from "react";
import { PestanasDeRuteo } from "./pestanas";

/** El marco de las pantallas de ruteo: las pestañas arriba y la pantalla debajo. */
export default function LayoutRuteo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={<div className="h-10 border-b border-line" />}>
        <PestanasDeRuteo />
      </Suspense>
      {children}
    </div>
  );
}
