import type { ReactNode } from "react";
import { cn } from "./cn";
import { CLASES_TONO, type Tono } from "./tonos";

/**
 * Pastilla con un texto ya redactado ("Cliente agente de retención", "vence en 4d"),
 * con ícono opcional adentro. Para el estado de un enum va `StatusBadge`.
 */
export function Etiqueta({ tono, children, className }: { tono: Tono; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", CLASES_TONO[tono], className)}>{children}</span>;
}
