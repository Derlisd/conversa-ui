/** Las tarjetas del panel del cliente, una sola vez por conversación abierta aunque el panel se dibuje en dos lugares. */
import { useCallback, useEffect, useState } from "react";
import { pedir } from "./cliente";
import { ErrorBandeja, fallaDe, mensajeDeError, type Falla } from "./errores";
import type { TarjetaLeida } from "./tipos";

type Leido = { id: string; pedido: string; tarjetas: TarjetaLeida[] | null; error: string | null; status: number | null; caida?: Falla };

export type Panel = {
  id: string | null;
  /** `null`: todavía no llegaron. Al releer quedan las anteriores. */
  tarjetas: TarjetaLeida[] | null;
  cargando: boolean;
  error: string | null;
  sesionVencida: boolean;
  /** Falló del lado de la API. */
  caida?: Falla;
  /** La conversación ya no es visible: el panel se cierra. */
  noDisponible: boolean;
  /** Relee salteando lo que la API tuviera guardado. */
  actualizar(): void;
  recargar(): void;
};

export function usePanel(id: string | null): Panel {
  const [orden, setOrden] = useState<{ id: string | null; vez: number; actualizar: boolean }>({ id, vez: 0, actualizar: false });
  // Lo pedido para otra no vuelve a valer al regresar.
  if (orden.id !== id) setOrden({ id, vez: 0, actualizar: false });
  const propia = orden.id === id;
  const vez = propia ? orden.vez : 0;
  const forzar = propia && orden.actualizar;
  const pedido = `${id}#${vez}`;
  const [leido, setLeido] = useState<Leido | null>(null);

  useEffect(() => {
    if (!id) return;
    const control = new AbortController();
    pedir<{ tarjetas: TarjetaLeida[] }>(`conversaciones/${id}/panel`, { consulta: forzar ? new URLSearchParams({ actualizar: "1" }) : undefined, signal: control.signal }).then(
      ({ tarjetas }) => !control.signal.aborted && setLeido({ id, pedido, tarjetas, error: null, status: null }),
      (e: unknown) =>
        !control.signal.aborted &&
        setLeido((previo) => ({ id, pedido, tarjetas: previo?.id === id ? previo.tarjetas : null, error: mensajeDeError(e), status: e instanceof ErrorBandeja ? e.status : null, caida: fallaDe(e) })),
    );
    return () => control.abort();
  }, [id, forzar, pedido]);

  const pedirOtraVez = useCallback((actualizar: boolean) => setOrden((o) => ({ id, vez: o.id === id ? o.vez + 1 : 1, actualizar })), [id]);
  const actualizar = useCallback(() => pedirOtraVez(true), [pedirOtraVez]);
  const recargar = useCallback(() => pedirOtraVez(false), [pedirOtraVez]);

  // Lo de otra conversación no se muestra nunca.
  const mio = leido?.id === id ? leido : null;
  const alDia = mio?.pedido === pedido;
  return {
    id,
    tarjetas: mio?.status === 404 ? null : (mio?.tarjetas ?? null),
    cargando: Boolean(id) && !alDia,
    error: alDia ? mio.error : null,
    sesionVencida: alDia && mio.status === 401,
    caida: alDia ? mio.caida : undefined,
    noDisponible: mio?.status === 404,
    actualizar,
    recargar,
  };
}
