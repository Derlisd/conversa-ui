"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { reintentarLote, reintentarUna, type EstadoReintento } from "./acciones";

/** Reintentar UNA entrega rendida: un botón por fila. El éxito redirige (ver `acciones.ts`). */
export function ReintentarUna({ tenantId, entregaId, filtro, extra = {} }: { tenantId: string; entregaId: string; filtro: string; extra?: Record<string, string> }) {
  const [estado, accion, pendiente] = useActionState<EstadoReintento, FormData>(reintentarUna, {});
  return (
    <form action={accion} className="grid justify-items-end gap-1.5 @max-[40rem]:justify-items-start">
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="entrega_id" value={entregaId} />
      <input type="hidden" name="estado" value={filtro} />
      {Object.entries(extra).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" variant="outline" size="sm" disabled={pendiente}>
        {pendiente ? "Reintentando…" : "Reintentar"}
      </Button>
      {estado.error ? (
        <p role="alert" className="m-0 max-w-70 text-xs text-bad-ink">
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
  extra = {},
}: {
  tenantId: string;
  ids: string[];
  /** Más ids que el tope por pedido: los que `prepararLote` dejó sin mandar. */
  omitidas: number;
  /** Rendidas que existen pero están en otra página de la lista: el botón no las alcanza y lo dice. */
  fueraDePagina: number;
  filtro: string;
  /** Los otros filtros de la lista (endpoint y días): vuelven en la URL tras reintentar. */
  extra?: Record<string, string>;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoReintento, FormData>(reintentarLote, {});
  const hay = ids.length + omitidas + fueraDePagina;
  const etiqueta = omitidas > 0 ? `Reintentar las primeras ${ids.length} (hay ${hay})` : fueraDePagina > 0 ? `Reintentar las ${ids.length} de esta página (hay ${hay})` : `Reintentar las ${ids.length}`;
  return (
    <form action={accion} className="grid justify-items-end gap-2">
      <input type="hidden" name="tenant_id" value={tenantId} />
      <input type="hidden" name="estado" value={filtro} />
      {Object.entries(extra).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {ids.map((id) => (
        <input key={id} type="hidden" name="entrega_ids" value={id} />
      ))}
      <Button type="submit" disabled={pendiente}>
        {pendiente ? "Reintentando…" : etiqueta}
      </Button>
      {estado.error ? (
        <p role="alert" className="m-0 max-w-70 text-xs text-bad-ink">
          {estado.error}
        </p>
      ) : null}
    </form>
  );
}
