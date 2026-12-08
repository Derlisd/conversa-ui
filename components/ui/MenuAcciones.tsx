"use client";

import { MoreHorizontal } from "lucide-react";
import { Button } from "./button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";

export type AccionMenu = {
  id: string;
  etiqueta: string;
  /** Rojo: la acción no tiene vuelta o corta un acceso. Igual debe pedir confirmación (la pide quien la recibe en `alElegir`). */
  destructiva?: boolean;
};

/**
 * El «⋯ Más acciones» de una fila: lo secundario detrás de un menú, para que una tabla con miles de filas no repita cuatro botones por renglón.
 * El menú NO ejecuta nada: `alElegir(id)` abre el diálogo de confirmación que vive FUERA del menú (los ítems se desmontan al cerrarse).
 * Necesita JavaScript: la pantalla que lo usa ofrece los formularios de siempre mientras no hidrata.
 *
 * `contexto` (el email, el nombre) entra en el nombre accesible, porque la tabla repite el mismo botón por fila.
 */
export function MenuAcciones({ acciones, alElegir, contexto }: { acciones: AccionMenu[]; alElegir: (id: string) => void; contexto?: string }) {
  return (
    // Sin `modal`: el foco y los `pointer-events` quedan libres cuando el ítem abre un diálogo.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={contexto ? `Más acciones (${contexto})` : "Más acciones"} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal aria-hidden />
          Más acciones
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {acciones.map((a) => (
          <DropdownMenuItem key={a.id} variant={a.destructiva ? "destructive" : "default"} onSelect={() => alElegir(a.id)}>
            {a.etiqueta}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
