import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { nombreDeCanalCorto } from "@/lib/canal";

/** Una forma por canal, para reconocerlo sin color. Mismo trazo que los íconos de lucide, que no trae los de las marcas. */
const FORMAS: Record<string, ReactNode> = {
  WHATSAPP: (
    <>
      <path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z" />
      <path d="M9 9c0 3.3 2.7 6 6 6l1-1.6-2.2-1-1 1c-1.2-.4-2.2-1.4-2.6-2.6l1-1-1-2.2z" />
    </>
  ),
  INSTAGRAM: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17 7h.01" />
    </>
  ),
  MESSENGER: (
    <>
      <path d="M12 3c-5 0-9 3.7-9 8.4 0 2.6 1.2 4.9 3.2 6.4V21l3-1.6c.9.2 1.8.4 2.8.4 5 0 9-3.7 9-8.4S17 3 12 3z" />
      <path d="m7 14 3.5-4 3 2.5L17 9" />
    </>
  ),
  SMS: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  EMAIL: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  WEBHOOK: <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />,
};

/** El ícono de un canal, con su nombre para el lector de pantalla y al pasar el cursor. */
export function IconoCanal({ tipo, className }: { tipo: string; className?: string }) {
  const nombre = nombreDeCanalCorto(tipo);
  return (
    <span role="img" aria-label={nombre} title={nombre} className={cn("inline-flex size-3.5 shrink-0", className)}>
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-full">
        {FORMAS[tipo] ?? <circle cx="12" cy="12" r="8" />}
      </svg>
    </span>
  );
}
