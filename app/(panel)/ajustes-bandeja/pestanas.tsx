"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

const PESTANAS = [
  { href: "/ajustes-bandeja", nombre: "General" },
  { href: "/ajustes-bandeja/etiquetas", nombre: "Etiquetas" },
  { href: "/ajustes-bandeja/etapas", nombre: "Etapas del tablero" },
  { href: "/ajustes-bandeja/respuestas", nombre: "Respuestas rápidas" },
  { href: "/ajustes-bandeja/resultados", nombre: "Resultados" },
  { href: "/ajustes-bandeja/vistas", nombre: "Vistas" },
  { href: "/ajustes-bandeja/panel", nombre: "Panel del cliente" },
] as const;

export function PestanasDeAjustes() {
  const ruta = usePathname();
  return (
    <nav aria-label="Secciones de los ajustes" className="flex gap-1 overflow-x-auto border-b border-line">
      {PESTANAS.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={ruta === p.href ? "page" : undefined}
          className={cn(
            "-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/40",
            ruta === p.href && "border-primary text-primary",
          )}
        >
          {p.nombre}
        </Link>
      ))}
    </nav>
  );
}
