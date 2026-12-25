import type { ComponentProps } from "react";
import { UserRound } from "lucide-react";
import { cn } from "./cn";

interface Props extends Omit<ComponentProps<"span">, "children"> {
  nombre: string | null;
  tamano?: "sm" | "md";
}

/** Primera letra de la primera y de la última palabra que empiece con una. Un teléfono o un símbolo no dan iniciales. */
function inicialesDe(nombre: string) {
  const letras = nombre
    .split(/\s+/)
    .map((palabra) => palabra.match(/^[^\p{L}\p{N}]*(\p{L})/u)?.[1])
    .filter((letra): letra is string => !!letra);
  return (letras.length > 1 ? letras[0] + letras[letras.length - 1] : (letras[0] ?? "")).toLocaleUpperCase("es");
}

/** Círculo con las iniciales de una persona; sin nombre, un ícono. Tamaño fijo: no mueve nada al cargar. */
export function Avatar({ nombre, tamano = "md", className, ...props }: Props) {
  const limpio = nombre?.trim().normalize("NFC") ?? "";
  const iniciales = inicialesDe(limpio);
  return (
    <span
      role="img"
      aria-label={limpio || "Sin nombre"}
      data-slot="avatar"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-primary/10 leading-none font-semibold text-brand-dark select-none dark:bg-primary/20 dark:text-brand-light",
        tamano === "sm" ? "size-7 text-[11px]" : "size-9 text-[13px]",
        className
      )}
      {...props}
    >
      {iniciales ? <span aria-hidden>{iniciales}</span> : <UserRound aria-hidden className={tamano === "sm" ? "size-4" : "size-5"} />}
    </span>
  );
}
