"use client";

import { Campo, cn, Input } from "@/components/ui";

/** Son datos que se guardan con la etiqueta, no colores del tema. */
export const PALETA = [
  ["azul", "#2563eb"],
  ["celeste", "#0891b2"],
  ["verde", "#16a34a"],
  ["oliva", "#65a30d"],
  ["amarillo", "#ca8a04"],
  ["naranja", "#ea580c"],
  ["rojo", "#dc2626"],
  ["rosa", "#db2777"],
  ["violeta", "#7c3aed"],
  ["gris", "#64748b"],
] as const;
export const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Elegir de la paleta o escribir un color propio. */
export function SelectorDeColor({ color, onColor }: { color: string; onColor(c: string): void }) {
  return (
    <>
      <div role="group" aria-label="Color" className="flex flex-wrap gap-2">
        {PALETA.map(([n, c]) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${n}`}
            aria-pressed={color.toLowerCase() === c}
            onClick={() => onColor(c)}
            style={{ backgroundColor: c }}
            className={cn("size-8 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/60", color.toLowerCase() === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")}
          />
        ))}
      </div>
      <Campo etiqueta="Código de color" ayuda="Para usar un color propio.">
        <Input value={color} onChange={(e) => onColor(e.target.value.trim())} maxLength={7} autoComplete="off" spellCheck={false} />
      </Campo>
    </>
  );
}
