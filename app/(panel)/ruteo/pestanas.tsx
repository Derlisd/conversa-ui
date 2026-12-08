"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

export const PESTANAS_DE_RUTEO = [
  { href: "/ruteo", nombre: "Configuración", exacta: true },
  { href: "/ruteo/vendedores", nombre: "Vendedores" },
  { href: "/ruteo/equipos", nombre: "Equipos" },
  { href: "/ruteo/ausencias", nombre: "Ausencias" },
  { href: "/ruteo/transicion", nombre: "Transición" },
  { href: "/ruteo/tablero", nombre: "Tablero" },
  { href: "/mi-empresa/atencion", nombre: "Mi atención" },
] as const;

/** Las pestañas del panel de ruteo: enlaces (cada una es una URL), la actual lleva `aria-current="page"`. */
/** Las que ve el AGENTE: lo suyo (ausencias, transición de su cartera, tablero y su atención). Las demás son del ADMIN. */
const SOLO_ADMIN = new Set(["/ruteo", "/ruteo/vendedores", "/ruteo/equipos"]);

export function PestanasDeRuteo({ esAgente = false }: { esAgente?: boolean }) {
  const ruta = usePathname();
  return (
    <nav aria-label="Secciones del ruteo" className="flex gap-1 overflow-x-auto border-b border-line">
      {PESTANAS_DE_RUTEO.filter((p) => !(esAgente && SOLO_ADMIN.has(p.href))).map((p) => {
        const activa = "exacta" in p ? ruta === p.href : ruta === p.href || ruta.startsWith(`${p.href}/`);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={activa ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/40",
              activa && "border-primary text-primary",
            )}
          >
            {p.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
