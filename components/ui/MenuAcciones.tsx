"use client";

import { useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "./button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";

export type AccionMenu = {
  id: string;
  etiqueta: string;
  /** Rojo: la acción no tiene vuelta o corta un acceso. Igual debe pedir confirmación (la pide quien la recibe en `alElegir`). `alElegir` también recibe el botón que abrió el menú: el diálogo que abre devuelve el foco ahí al cerrarse (los ítems ya no existen). */
  destructiva?: boolean;
};

/**
 * El «⋯ Más acciones» de una fila: lo secundario detrás de un menú, para que una tabla con miles de filas no repita cuatro botones por renglón.
 * El menú NO ejecuta nada: `alElegir(id)` abre el diálogo de confirmación que vive FUERA del menú (los ítems se desmontan al cerrarse).
 * Necesita JavaScript: la pantalla que lo usa ofrece los formularios de siempre mientras no hidrata.
 *
 * `etiqueta` es el texto del botón (por defecto «Más acciones»). `contexto` (el email, el nombre) entra en el nombre accesible, porque la tabla repite el mismo botón por fila.
 */
export function MenuAcciones({ acciones, alElegir, contexto, etiqueta = "Más acciones" }: { acciones: AccionMenu[]; alElegir: (id: string, disparador: HTMLElement | null) => void; contexto?: string; etiqueta?: string }) {
  const disparador = useRef<HTMLButtonElement>(null);
  return (
    // Sin `modal`: el foco y los `pointer-events` quedan libres cuando el ítem abre un diálogo.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button ref={disparador} type="button" variant="outline" size="sm" aria-label={contexto ? `${etiqueta} (${contexto})` : etiqueta} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal aria-hidden />
          {etiqueta}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {acciones.map((a) => (
          <DropdownMenuItem key={a.id} variant={a.destructiva ? "destructive" : "default"} onSelect={() => alElegir(a.id, disparador.current)}>
            {a.etiqueta}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
