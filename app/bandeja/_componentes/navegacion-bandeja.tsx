"use client";

import { Archive, Bot, Clock, Inbox, MessagesSquare, UserRound, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import type { ContadoresBandeja, Pestania } from "@/lib/bandeja/tipos";

export const PESTANIAS: Record<Pestania, { nombre: string; icono: LucideIcon }> = {
  mias: { nombre: "Mías", icono: UserRound },
  sin_asignar: { nombre: "Sin asignar", icono: Inbox },
  equipo: { nombre: "Mi equipo", icono: Users },
  todas: { nombre: "Todas", icono: MessagesSquare },
  bot: { nombre: "Con el bot", icono: Bot },
  pospuestas: { nombre: "Pospuestas", icono: Clock },
  cerradas: { nombre: "Cerradas", icono: Archive },
};

type Props = {
  pestania: Pestania;
  contadores: ContadoresBandeja | null;
  onElegir(pestania: Pestania): void;
  /** Debajo de las pestañas: las vistas guardadas. */
  children?: ReactNode;
};

export function NavegacionBandeja({ pestania, contadores, onElegir, children }: Props) {
  return (
    <div className="flex flex-col gap-4 p-2">
      <nav aria-label="Pestañas" className="flex flex-col gap-0.5">
        {(Object.keys(PESTANIAS) as Pestania[]).map((p) => {
          const { nombre, icono: Icono } = PESTANIAS[p];
          const cuantas = p === "cerradas" ? undefined : contadores?.[p];
          return (
            <button
              key={p}
              type="button"
              data-cierra-hoja
              aria-current={p === pestania ? "page" : undefined}
              onClick={() => onElegir(p)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium outline-none pointer-coarse:py-3",
                "hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary/40",
                "aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary",
              )}
            >
              <Icono className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{nombre}</span>
              {cuantas !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{cuantas}</span>}
              {/* Lo mío sin leer salta a la vista sin abrir la pestaña. */}
              {p === "mias" && Boolean(contadores?.no_leidas_mias) && <span aria-hidden className="size-2 rounded-full bg-primary" />}
            </button>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
