"use client";

import { useActionState } from "react";
import estilos from "../empresas/empresas.module.css";
import { cambiarTecho, type EstadoTecho } from "./acciones";

/**
 * El campo acepta vacío (= sin techo) y `0` (también sin techo). Es de texto y no `type="number"` a propósito:
 * un `min=0` del navegador frenaría el negativo con SU mensaje, sin llegar a nuestra validación.
 */
export function FormularioTecho({ tenantId, techo, periodo }: { tenantId: string; techo: number | null; periodo: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoTecho, FormData>(cambiarTecho, {});
  return (
    <form action={accion} className={estilos.formulario}>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="periodo" value={periodo} />
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="techo">
          Techo mensual (mensajes)
        </label>
        <input
          key={`${techo}-${estado.valor ?? ""}`}
          id="techo"
          name="techo"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={estado.valor ?? (techo === null ? "" : String(techo))}
          className={`${estilos.entrada} ${estilos.datos}`}
        />
        <p className={estilos.ayuda}>Vacío o 0 es sin techo. Se guarda y se muestra, pero todavía no corta ningún envío.</p>
      </div>
      <button type="submit" className={estilos.primario} disabled={pendiente}>
        {pendiente ? "Guardando…" : "Guardar techo"}
      </button>
    </form>
  );
}
