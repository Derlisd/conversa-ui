import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "./cn";
import { CLASES_TONO } from "./tonos";

type TonoNota = "info" | "warn" | "bad" | "ok";

/** Aviso de bloque (admite listas adentro, a diferencia del Aviso de una línea). */
export function Nota({ tono = "info", children, className }: { tono?: TonoNota; children: ReactNode; className?: string }) {
  const Icono = tono === "bad" ? CircleAlert : tono === "warn" ? TriangleAlert : tono === "ok" ? CircleCheck : Info;
  return (
    <div role={tono === "bad" ? "alert" : undefined} className={cn("flex gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-relaxed", CLASES_TONO[tono], className)}>
      <Icono className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 [&_ul]:mt-1 [&_ul]:list-disc [&_ul]:ps-4">{children}</div>
    </div>
  );
}
