"use client";

import { MessageSquareOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { Avatar, EmptyState } from "@/components/ui";
import { useConversacion } from "@/lib/bandeja/hilo";
import type { Nombres } from "@/lib/bandeja/nombres";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import type { Contexto } from "./aplicacion";
import { Hilo } from "./hilo";

type Props = {
  id: string;
  /** El nombre que ya mostraba la lista, mientras llega el detalle. */
  nombre?: string;
  contexto: Contexto;
  nombres: Nombres;
  /** Algo salió o cambió: la lista y los contadores quedaron viejos. */
  onCambio(): void;
  onLeida(id: string): void;
  onNoDisponible(id: string): void;
  /** La bandeja dejó de estar habilitada o cambió de modo. */
  onModo(): void;
  onVolver(): void;
};

function quienAtiende(d: DetalleConversacion, yo: string) {
  if (d.estado === "CERRADA") return "Cerrada";
  if (d.estado === "BOT") return "La atiende el bot";
  if (!d.asignado) return "Sin asignar";
  return d.asignado.usuario_id === yo ? "La atendés vos" : `La atiende ${d.asignado.nombre}`;
}

/** Una conversación abierta. Se monta con `key={id}`: nada de una (posición, avisos, pedidos en vuelo) pasa a otra. */
export function Conversacion({ id, nombre, contexto, nombres, onCambio, onLeida, onNoDisponible, onModo, onVolver }: Props) {
  const { yo } = contexto;
  const conversacion = useConversacion(id);
  const { detalle, noDisponible, codigo } = conversacion;

  const avisos = useRef({ onNoDisponible, onModo });
  useEffect(() => {
    avisos.current = { onNoDisponible, onModo };
  });
  useEffect(() => {
    if (noDisponible) avisos.current.onNoDisponible(id);
  }, [noDisponible, id]);
  useEffect(() => {
    if (codigo === "BANDEJA_SOLO_ADMIN" || codigo === "BANDEJA_EN_MODO_CHATWOOT") avisos.current.onModo();
  }, [codigo]);

  if (noDisponible) {
    return (
      <EmptyState
        icono={<MessageSquareOff aria-hidden className="size-5" />}
        titulo="Ya no tenés acceso a esta conversación"
        descripcion="Puede que la hayan asignado a otra persona."
        accion={{ etiqueta: "Volver a la lista", onClick: onVolver }}
        className="my-auto"
      />
    );
  }

  const titulo = detalle ? detalle.contacto.nombre?.trim() || detalle.contacto.telefono_e164 || "Sin nombre" : (nombre ?? "Conversación");
  return (
    <div data-conversacion={id} className="@container flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line bg-surface px-4 py-2">
        <Avatar nombre={detalle ? detalle.contacto.nombre : (nombre ?? null)} tamano="sm" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{titulo}</h2>
          <p className="truncate text-xs text-muted-foreground">{detalle ? `${detalle.canal.nombre} · ${quienAtiende(detalle, yo)}` : "Cargando…"}</p>
        </div>
      </div>
      <Hilo conversacion={conversacion} yo={yo} nombres={nombres} onVisto={() => undefined} onLeida={() => onLeida(id)} onCambio={onCambio} />
    </div>
  );
}
