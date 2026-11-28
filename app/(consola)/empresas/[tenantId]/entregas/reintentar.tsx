"use client";

import { useActionState } from "react";
import estilos from "../../empresas.module.css";
import propios from "./entregas.module.css";
import { reintentarLote, reintentarUna, type EstadoReintento } from "./acciones";

/** Reintentar UNA entrega rendida: un botón por fila. El éxito redirige (ver `acciones.ts`). */
export function ReintentarUna({ tenantId, entregaId, filtro }: { tenantId: string; entregaId: string; filtro: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoReintento, FormData>(reintentarUna, {});
  return (
    <form action={accion} className={propios.accionFila}>
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="entrega_id" value={entregaId} />
      <input type="hidden" name="estado" value={filtro} />
      <button type="submit" disabled={pendiente} className={estilos.secundario}>
        {pendiente ? "Reintentando…" : "Reintentar"}
      </button>
      {estado.error ? (
        <p role="alert" className={propios.error}>
          {estado.error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * "Reintentar las N": manda en UN pedido los ids de las rendidas que la lista muestra, no un filtro
 * (R5: la consola sabe qué entregas está mostrando, y mandar los ids hace imposible "reintentá todo lo
 * que existió"). `ids` ya viene acotado al tope por quien lo arma; `omitidas` es lo que quedó afuera.
 */
export function ReintentarLote({
  tenantId,
  ids,
  omitidas,
  fueraDePagina,
  filtro,
}: {
  tenantId: string;
  ids: string[];
  /** Más ids que el tope por pedido: los que `prepararLote` dejó sin mandar. */
  omitidas: number;
  /** Rendidas que existen pero están en otra página de la lista: el botón no las alcanza y lo dice. */
  fueraDePagina: number;
  filtro: string;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoReintento, FormData>(reintentarLote, {});
  const hay = ids.length + omitidas + fueraDePagina;
  const etiqueta = omitidas > 0 ? `Reintentar las primeras ${ids.length} (hay ${hay})` : fueraDePagina > 0 ? `Reintentar las ${ids.length} de esta página (hay ${hay})` : `Reintentar las ${ids.length}`;
  return (
    <form action={accion} className={propios.lote}>
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="estado" value={filtro} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="entrega_ids" value={id} />
      ))}
      <button type="submit" disabled={pendiente} className={estilos.primario}>
        {pendiente ? "Reintentando…" : etiqueta}
      </button>
      {estado.error ? (
        <p role="alert" className={propios.error}>
          {estado.error}
        </p>
      ) : null}
    </form>
  );
}
