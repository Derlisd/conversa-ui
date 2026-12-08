"use client";

import { Label } from "@/components/ui";

/**
 * Un grupo de casillas del formulario (permisos, tipos de canal, eventos). Son `<input type="checkbox">` nativas, no el
 * Checkbox del kit (un botón de radix): los formularios con `action={accion}` tienen que degradar a un POST real sin
 * JavaScript, y una casilla nativa viaja en el envío aunque la página no haya hidratado.
 */
export function GrupoCasillas({
  leyenda,
  nombre,
  opciones,
  elegidas,
  onAlternar,
}: {
  leyenda: string;
  nombre: string;
  opciones: readonly { valor: string; etiqueta: string }[];
  elegidas: string[];
  onAlternar: (valor: string) => void;
}) {
  return (
    <fieldset className="col-span-full flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-1 p-0 font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{leyenda}</legend>
      {opciones.map((o) => (
        <Label key={o.valor} variante="opcion" className="cursor-pointer">
          <input
            type="checkbox"
            name={nombre}
            value={o.valor}
            checked={elegidas.includes(o.valor)}
            onChange={() => onAlternar(o.valor)}
            className="size-4 shrink-0 accent-primary"
          />
          {o.etiqueta}
        </Label>
      ))}
    </fieldset>
  );
}
