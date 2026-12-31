"use client";

import { Undo2, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, cn } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import type { AccionSugerida, CambioDeEtapa } from "@/lib/bandeja/tipos";
import { MotivoDePerdida } from "./motivo-de-perdida";

type AccionEtapa = Extract<AccionSugerida, { tipo: "ETAPA" }>;
type Aviso = { texto: string; mal?: boolean; deshacer?: { de: string; a: string } };

/** Pasar de etapa la conversación abierta, con cómo quedó y «Deshacer». El tablero tiene lo suyo, con la tarjeta que viaja. */
export function usePasarDeEtapa({ id, nombre, onCambio }: { id: string; nombre: string; onCambio(): void }): { pasar(accion: AccionEtapa): void; ocupado: boolean; aviso: ReactNode } {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [perdida, setPerdida] = useState<AccionEtapa | null>(null);
  /** El doble clic llega antes de que el botón se deshabilite. */
  const enVuelo = useRef(false);

  async function guardar(desde: string, destino: string, motivo: string | undefined, alListo: Aviso) {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setOcupado(true);
    setAviso(null);
    try {
      await pedir<CambioDeEtapa>(`conversaciones/${id}/etapa`, { metodo: "PUT", cuerpo: { etapa_id: destino, desde_etapa_id: desde, ...(motivo ? { motivo } : {}) } });
      setAviso(alListo);
    } catch (error) {
      const cambio = error instanceof ErrorBandeja && error.codigo === "ETAPA_CAMBIO";
      setAviso({ texto: cambio ? "Alguien la movió antes: la dejamos donde está." : mensajeDeError(error), mal: true });
    } finally {
      enVuelo.current = false;
      setOcupado(false);
      onCambio();
    }
  }
  const mover = ({ etapa, desde_etapa_id: desde }: AccionEtapa, motivo?: string) => void guardar(desde, etapa.id, motivo, { texto: `Pasó a ${etapa.nombre}.`, deshacer: { de: etapa.id, a: desde } });

  return {
    ocupado,
    pasar: (accion) => (accion.etapa.tipo === "PERDIDA" ? setPerdida(accion) : mover(accion)),
    aviso: (
      <>
        {aviso && (
          <div role={aviso.mal ? "alert" : "status"} className={cn("flex shrink-0 items-center gap-2 border-b px-3 py-1 text-sm @3xl/marco:px-4", aviso.mal ? "border-bad/30 bg-bad-soft text-bad-ink" : "border-line bg-surface")}>
            <span className="min-w-0 flex-1">{aviso.texto}</span>
            {aviso.deshacer && (
              <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => void guardar(aviso.deshacer!.de, aviso.deshacer!.a, undefined, { texto: "Deshecho: volvió a la etapa anterior." })}>
                <Undo2 aria-hidden />
                Deshacer
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar el aviso" onClick={() => setAviso(null)}>
              <X aria-hidden />
            </Button>
          </div>
        )}
        {perdida && (
          <MotivoDePerdida
            etapa={perdida.etapa}
            nombre={nombre}
            onCancelar={() => setPerdida(null)}
            onConfirmar={(motivo) => {
              setPerdida(null);
              mover(perdida, motivo || undefined);
            }}
          />
        )}
      </>
    ),
  };
}
