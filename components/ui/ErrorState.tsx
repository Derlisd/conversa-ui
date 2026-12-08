"use client"

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "./button";
import { cn } from "./cn";

interface Props {
  error: unknown;
  onReintentar?: () => void;
  titulo?: ReactNode;
  descripcion?: ReactNode;
  /** Texto del botón (por defecto «Reintentar»). */
  etiquetaReintentar?: string;
  /** `h1` cuando el error ES la pantalla (una página de error); `p` dentro de una tarjeta o tabla. */
  como?: "p" | "h1";
  className?: string;
}

const detalleDe = (e: unknown) => (e instanceof Error ? e.message : typeof e === "string" ? e : null);

/** Error de carga: qué pasó y un Reintentar. Nunca una pantalla en blanco. */
export function ErrorState({ error, onReintentar, titulo, descripcion, etiquetaReintentar = "Reintentar", como: Titulo = "p", className }: Props) {
  const detalle = detalleDe(error);
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <div className="grid size-11 place-items-center rounded-xl bg-bad-soft text-bad">
        <TriangleAlert className="size-5" aria-hidden />
      </div>
      <div className="max-w-sm">
        <Titulo className="font-display text-base font-semibold text-ink">{titulo ?? "No se pudo cargar"}</Titulo>
        <p className="mt-1 text-sm text-muted-foreground">{descripcion ?? "Ocurrió un error inesperado. Probá de nuevo en unos segundos."}</p>
        {detalle && <p className="mt-2 font-mono text-xs break-words text-muted-foreground">{detalle}</p>}
      </div>
      {onReintentar && (
        <Button variant="outline" onClick={onReintentar}>
          {etiquetaReintentar}
        </Button>
      )}
    </div>
  );
}
