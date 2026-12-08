"use client";

import { useActionState } from "react";
import { Button, Campo, Input, Nota } from "@/components/ui";
import { cambiarTecho, type EstadoTecho } from "./acciones";

/**
 * El campo acepta vacío (= sin techo) y `0` (también sin techo). Es de texto y no `type="number"` a propósito:
 * un `min=0` del navegador frenaría el negativo con SU mensaje, sin llegar a nuestra validación.
 */
export function FormularioTecho({ tenantId, techo, periodo }: { tenantId: string; techo: number | null; periodo: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoTecho, FormData>(cambiarTecho, {});
  return (
    <form action={accion} className="flex max-w-md flex-col gap-3">
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="periodo" value={periodo} />
      <Campo etiqueta="Techo mensual (mensajes)" id={`techo-${tenantId}`} ayuda="Vacío o 0 es sin techo. Se guarda y se muestra, pero todavía no corta ningún envío.">
        <Input
          key={`${techo}-${estado.valor ?? ""}`}
          name="techo"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={estado.valor ?? (techo === null ? "" : String(techo))}
          className="font-mono"
        />
      </Campo>
      <div>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar techo"}
        </Button>
      </div>
    </form>
  );
}
