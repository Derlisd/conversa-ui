import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui";

export interface SeccionNav {
  href: string;
  nombre: string;
  icono: LucideIcon;
  /** Pegada al pie de la barra lateral (ej. «Tu cuenta»). */
  abajo?: boolean;
}

/** Una sección está activa en su ruta y en las de abajo (`/empresas` marca `/empresas/x/canales`). */
export const esActiva = (ruta: string, href: string) => ruta === href || ruta.startsWith(`${href}/`);

/**
 * La lista de enlaces de la barra lateral. Sin hooks: el que sabe la ruta (el riel de cada área, que usa `usePathname`)
 * se la pasa en `ruta`; sin ella (`RielVacio`, el fallback del Suspense) no marca ninguna y el marco no salta.
 * La sección actual lleva `aria-current="page"`. En pantallas angostas se vuelve una tira horizontal.
 */
export function Navegacion({ etiqueta, secciones, ruta }: { etiqueta: string; secciones: readonly SeccionNav[]; ruta?: string }) {
  return (
    <nav aria-label={etiqueta} className="flex min-w-0 flex-1 gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible md:px-3 md:py-3">
      {secciones.map(({ href, nombre, icono: Icono, abajo }) => (
        <Link
          key={href}
          href={href}
          aria-current={ruta !== undefined && esActiva(ruta, href) ? "page" : undefined}
          className={cn(
            "flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none",
            "hover:bg-accent hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/40",
            "aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary",
            abajo && "md:mt-auto",
          )}
        >
          <Icono className="size-[18px] shrink-0" aria-hidden />
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
