import { cn } from "./cn";
import { CLASES_TONO, tonoDeColorMui } from "./tonos";

type Enumeracion = Readonly<Record<string, { label: string; color?: string }>>;

interface Props {
  /** Clave de la enumeración (ej. "ACTIVO"). Nunca un texto ni un color. */
  estado: string | null | undefined;
  /** Enumeración que traduce la clave a etiqueta y color (`{ CLAVE: { label, color } }`, color con nombres tipo MUI: success, warning, error, info). */
  enumeracion: Enumeracion;
  className?: string;
}

/** Estado como pastilla: etiqueta y tono salen del enum, no de la pantalla. */
export function StatusBadge({ estado, enumeracion, className }: Props) {
  const def = estado ? enumeracion[estado] : undefined;
  const tono = def ? tonoDeColorMui(def.color) : "neutro";
  return (
    <span
      data-tono={tono}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        CLASES_TONO[tono],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {def?.label ?? "Desconocido"}
    </span>
  );
}
