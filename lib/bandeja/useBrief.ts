/** El resumen de la derivación: el que trae el detalle, más pedirlo una vez al abrir. */
import { useCallback, useEffect, useRef, useState } from "react";
import { pedir } from "./cliente";
import type { BriefPublico, DetalleConversacion } from "./tipos";

/** Si para entonces no llegó el aviso de que está, se relee una vez y se deja de decir que viene. */
const PACIENCIA_MS = 60_000;

export function useBrief({ detalle, activo, refrescar }: { detalle: DetalleConversacion | null; /** Generar es una escritura: pide permiso para escribir. */ activo: boolean; refrescar(): void }) {
  /** Lo que contestó el pedido, sobre qué detalle: uno más nuevo le gana. */
  const [pedido, setPedido] = useState<{ sobre: DetalleConversacion; brief: BriefPublico | null } | null>(null);
  /** Se pidió uno nuevo cuando estaba este. */
  const [espera, setEspera] = useState<{ de: string | null } | null>(null);
  const [demorado, setDemorado] = useState(false);
  const actual = useRef({ detalle, refrescar });
  useEffect(() => {
    actual.current = { detalle, refrescar };
  });

  const actualizar = useCallback(() => {
    const { detalle: sobre } = actual.current;
    if (!sobre) return;
    setEspera({ de: sobre.brief?.generado_en ?? null });
    pedir<{ brief: BriefPublico | null } | undefined>(`conversaciones/${sobre.id}/brief`, { metodo: "POST", propia: true }).then(
      (r) => {
        // Ya estaba al día: no hay ninguno en camino.
        if (!r?.brief?.desactualizado) setEspera(null);
        const { detalle: ahora, refrescar: releer } = actual.current;
        if (ahora?.id !== sobre.id || r?.brief === undefined) return;
        if (ahora === sobre) setPedido({ sobre, brief: r.brief });
        else releer();
      },
      () => setEspera(null),
    );
  }, []);

  // Si se deriva de nuevo con la conversación abierta, esa es otra.
  const abierta = activo && detalle && detalle.estado !== "BOT" && detalle.estado !== "CERRADA" ? `${detalle.id} ${detalle.derivada_en}` : null;
  const pedida = useRef<string | null>(null);
  useEffect(() => {
    if (!abierta || pedida.current === abierta) return;
    pedida.current = abierta;
    actualizar();
  }, [abierta, actualizar]);

  const brief = (pedido && pedido.sobre === detalle ? pedido.brief : detalle?.brief) ?? null;
  const enCamino = brief?.estado === "PENDIENTE" || Boolean(espera && brief?.desactualizado && brief.generado_en === espera.de);
  useEffect(() => {
    if (!enCamino) return;
    const t = setTimeout(() => {
      setDemorado(true);
      setEspera(null);
      actual.current.refrescar();
    }, PACIENCIA_MS);
    return () => {
      clearTimeout(t);
      setDemorado(false);
    };
  }, [enCamino]);

  return { brief, preparando: enCamino && !demorado, actualizar };
}
