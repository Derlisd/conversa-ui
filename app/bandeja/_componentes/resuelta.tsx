"use client";

import { CircleCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { contarOtraAbierta } from "./acciones";

const A_LA_VISTA_MS = 12_000;

type Props = {
  id: string;
  nombre: string;
  /** Volvió a estar abierta, o ya había otra con ese cliente: hay que ir a esa. */
  onReabierta(id: string): void;
  onCerrar(): void;
};

/** Lo que se acaba de resolver, con cómo deshacerlo. Se va solo, salvo que se lo esté mirando o que deshacer haya fallado. */
export function Resuelta({ id, nombre, onReabierta, onCerrar }: Props) {
  const [mirando, setMirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enVuelo = useRef(false);
  const cerrar = useRef(onCerrar);
  useEffect(() => {
    cerrar.current = onCerrar;
  });
  const quieto = mirando || ocupado || error !== null;
  useEffect(() => {
    if (quieto) return;
    const reloj = setTimeout(() => cerrar.current(), A_LA_VISTA_MS);
    return () => clearTimeout(reloj);
  }, [quieto]);

  async function deshacer() {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setOcupado(true);
    setError(null);
    try {
      await pedir(`conversaciones/${id}/reabrir`, { metodo: "POST" });
      onReabierta(id);
    } catch (e) {
      const otra = e instanceof ErrorBandeja && e.codigo === "HAY_OTRA_ABIERTA" ? e.extra.conversacion_id : undefined;
      if (otra) {
        contarOtraAbierta(otra);
        onReabierta(otra);
      } else setError(mensajeDeError(e));
    } finally {
      enVuelo.current = false;
      setOcupado(false);
    }
  }

  return (
    <div
      onPointerEnter={() => setMirando(true)}
      onPointerLeave={() => setMirando(false)}
      onFocus={() => setMirando(true)}
      onBlur={() => setMirando(false)}
      className="pointer-events-auto flex items-center gap-2 rounded-xl border border-line bg-surface py-2 pr-2 pl-3 text-sm text-ink shadow-lg"
    >
      <CircleCheck aria-hidden className="size-4 shrink-0 text-ok-ink" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 wrap-anywhere">Resolviste la conversación de {nombre}</p>
        {error && <p className="text-xs text-bad-ink">No se pudo deshacer. {error}</p>}
      </div>
      <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => void deshacer()}>
        {ocupado ? "Deshaciendo…" : "Deshacer"}
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={onCerrar}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
