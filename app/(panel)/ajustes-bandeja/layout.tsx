import { Suspense } from "react";
import { PestanasDeAjustes } from "./pestanas";

/** El marco de los ajustes de la bandeja: las pestañas arriba y la pantalla debajo. */
export default function LayoutAjustesBandeja({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      {/* `usePathname()` pide un Suspense. */}
      <Suspense fallback={<div className="h-10 border-b border-line" />}>
        <PestanasDeAjustes />
      </Suspense>
      {children}
    </div>
  );
}
