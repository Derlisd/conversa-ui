import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Une clases condicionales y resuelve conflictos de Tailwind (gana la última). */
export const cn = (...clases: ClassValue[]) => twMerge(clsx(clases));
