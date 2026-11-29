"use client";

import { useActionState } from "react";
import estilos from "../../empresas.module.css";
import propios from "./webhooks.module.css";
import { darDeBajaAction, type EstadoBaja } from "./acciones";
import { MOTIVO_MAX, MOTIVO_MIN } from "./motivo";

/**
 * El formulario de la baja de UN endpoint. Dice qué va a pasar ANTES de que pase (nada de "¿Está seguro?") y pide el
 * motivo, obligatorio: `required` acá, y la Server Action lo vuelve a exigir (el navegador no es una garantía).
 * Los ids van atados a la acción con `bind`, no en campos editables.
 */
export function DarDeBaja({ tenantId, webhookId, pendientes, rendidas }: { tenantId: string; webhookId: string; pendientes: number; rendidas: number }) {
  const [estado, accion, pendiente] = useActionState<EstadoBaja, FormData>(darDeBajaAction.bind(null, tenantId, webhookId), {});
  const id = `motivo-${webhookId}`;
  return (
    <details className={propios.baja}>
      <summary>Dar de baja este endpoint</summary>
      <form action={accion}>
        <p className={propios.efecto}>
          Va a desactivar este endpoint y a cancelar sus entregas pendientes ({pendientes}) y rendidas ({rendidas}). Queda registrado con tu nombre, la fecha y el motivo que escribas. Las entregas que ya llegaron no se tocan.
        </p>
        {estado.error ? (
          <p role="alert" className={estilos.aviso}>
            {estado.error}
          </p>
        ) : null}
        <div className={estilos.campo}>
          <label className={estilos.etiqueta} htmlFor={id}>
            Motivo (obligatorio)
          </label>
          <input id={id} name="motivo" type="text" required minLength={MOTIVO_MIN} maxLength={MOTIVO_MAX} autoComplete="off" className={estilos.entrada} />
          <p className={estilos.ayuda}>
            De {MOTIVO_MIN} a {MOTIVO_MAX} caracteres. Por ejemplo: el cliente cerró ese endpoint.
          </p>
        </div>
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Dando de baja…" : "Dar de baja y cancelar sus entregas"}
        </button>
      </form>
    </details>
  );
}
