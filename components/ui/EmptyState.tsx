"use client"

import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { Button } from "./button";
import { cn } from "./cn";

interface Props {
  titulo: ReactNode;
  descripcion?: ReactNode;
  icono?: ReactNode;
  /** Qué puede hacer el usuario ahora (CTA). */
  accion?: { etiqueta: ReactNode; onClick: () => void };
  /** Segunda opción, de menos peso que la principal (ej. «Nueva regla» junto a «Armar con ayuda»). */
  accionSecundaria?: { etiqueta: ReactNode; onClick: () => void };
  /** Link a la guía de la pantalla. */
  ayuda?: { etiqueta: ReactNode; href: string };
  className?: string;
}

/** Lista vacía: explica por qué y ofrece el siguiente paso. */
export function EmptyState({ titulo, descripcion, icono, accion, accionSecundaria, ayuda, className }: Props) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <div className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
        {icono ?? <Inbox className="size-5" aria-hidden />}
      </div>
      <div className="max-w-sm">
        <p className="font-display text-base font-semibold text-ink">{titulo}</p>
        {descripcion && <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {(accion || accionSecundaria || ayuda) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {accion && <Button onClick={accion.onClick}>{accion.etiqueta}</Button>}
          {accionSecundaria && (
            <Button variant="outline" onClick={accionSecundaria.onClick}>
              {accionSecundaria.etiqueta}
            </Button>
          )}
          {ayuda && (
            <a href={ayuda.href} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              {ayuda.etiqueta}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
