import { Suspense } from "react";
import { Esqueleto } from "@/components/ui";
import { PestanasDeAjustes } from "./pestanas";
import { SoloAdmin } from "./solo-admin";

/** El marco de los ajustes de la bandeja: las pestañas arriba y la pantalla debajo. */
export default function LayoutAjustesBandeja({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      {/* `usePathname()` pide un Suspense. */}
      <Suspense fallback={<div className="h-10 border-b border-line" />}>
        <PestanasDeAjustes />
      </Suspense>
      <Suspense fallback={<Esqueleto.Formulario />}>
        <SoloAdmin>{children}</SoloAdmin>
      </Suspense>
    </div>
  );
}
