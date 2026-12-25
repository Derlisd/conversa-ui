"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import type { EstadoConexion } from "@/lib/bandeja/eventos";
import { AvisoSesion } from "./aviso-sesion";

type Props = {
  estado: EstadoConexion;
  /** La lista ya está diciendo que la sesión venció. */
  sesionAvisada: boolean;
  onReconectar(): void;
};

/** Franja bajo la cabecera, solo cuando la bandeja dejó de estar al día. */
export function AvisoConexion({ estado, sesionAvisada, onReconectar }: Props) {
  if (estado === "sin_sesion") return sesionAvisada ? null : <AvisoSesion onReintentar={onReconectar} />;
  if (estado === "reemplazada" || estado === "sin_acceso") {
    const reemplazada = estado === "reemplazada";
    return (
      <div role="alert" className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-warn-soft px-4 py-2 text-sm text-warn-ink">
        <p className="font-medium">{reemplazada ? "La bandeja está abierta en otra pestaña" : "Las novedades dejaron de llegar a esta pantalla"}</p>
        <Button type="button" variant="outline" size="sm" onClick={onReconectar}>
          {reemplazada ? "Usar acá" : "Reintentar"}
        </Button>
      </div>
    );
  }
  return (
    <div role="status" className="shrink-0">
      {estado === "reconectando" && (
        <p className="flex items-center justify-center gap-1.5 bg-muted px-4 py-1 text-xs font-medium text-muted-foreground">
          <RefreshCw aria-hidden className="size-3 motion-safe:animate-spin" />
          Reconectando…
        </p>
      )}
    </div>
  );
}
