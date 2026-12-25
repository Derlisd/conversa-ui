"use client";

import { CircleCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { desdeAca } from "@/lib/bandeja/gestos";
import { contarOtraAbierta } from "./acciones";

const A_LA_VISTA_MS = 12_000;

/** Lo que cambió desde el cierre, y por eso no volvió a como estaba. */
const SIN_RESTAURAR: Record<string, string> = {
  PERSONA: "Quien la atendía ya no está: quedó sin asignar.",
  EQUIPO: "El equipo que la tenía ya no está activo.",
  BOT: "El bot está apagado: quedó sin asignar.",
  POSPUESTA: "Ya no queda pospuesta: pasó la fecha.",
};

/** Lo que pasó con una conversación que no es la abierta. */
export type Noticia = { id: string; /** El cliente. */ nombre: string; texto: string };

const CAJA = "pointer-events-auto flex items-center gap-2 rounded-xl border border-line bg-surface py-2 pr-2 pl-3 text-sm text-ink shadow-lg";

const Cerrar = ({ onClick }: { onClick(): void }) => (
  <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={onClick}>
    <X aria-hidden />
  </Button>
);

/** Queda hasta que se cierra o se va a la conversación. */
export function NoticiaDe({ nombre, texto, onIr, onCerrar }: Noticia & { onIr?: () => void; onCerrar(): void }) {
  return (
    <div className={CAJA}>
      <p className="min-w-0 flex-1 wrap-anywhere">{texto}</p>
      {onIr && (
        <Button type="button" variant="outline" size="sm" aria-label={`Ir a la conversación con ${nombre}`} onClick={onIr}>
          Ir
        </Button>
      )}
      <Cerrar onClick={onCerrar} />
    </div>
  );
}

type Props = {
  id: string;
  nombre: string;
  /** Quedó algo escrito en ella. */
  sinEnviar: boolean;
  /**
   * Volvió a estar abierta (`id`), o ya había otra con ese cliente y es esa. `seguir`: la persona no hizo otra cosa mientras tanto;
   * si no, no se la mueve. `contar`: lo que hay que decirle.
   */
  onReabierta(id: string, seguir: boolean, contar: Noticia | null): void;
  /** No se pudo, y este aviso ya no está para decirlo. */
  onFallo(noticia: Noticia): void;
  onCerrar(): void;
};

/** Lo que se acaba de resolver, con cómo deshacerlo. Se va solo, salvo que se lo esté mirando o que deshacer haya fallado. */
export function Resuelta({ id, nombre, sinEnviar, onReabierta, onFallo, onCerrar }: Props) {
  const [mirando, setMirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** La API dijo que ya no se puede: no se ofrece de nuevo. */
  const [tarde, setTarde] = useState(false);
  const enVuelo = useRef(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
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
    const sigue = desdeAca();
    setOcupado(true);
    setError(null);
    try {
      const { sin_restaurar } = await pedir<{ sin_restaurar: string[] }>(`conversaciones/${id}/deshacer-cierre`, { metodo: "POST" });
      const falta = sin_restaurar.flatMap((que) => SIN_RESTAURAR[que] ?? []);
      const seguir = sigue();
      onReabierta(id, seguir, seguir && !falta.length ? null : { id, nombre, texto: [`Reabriste la conversación de ${nombre}.`, ...falta].join(" ") });
    } catch (e) {
      const otra = e instanceof ErrorBandeja && e.codigo === "HAY_OTRA_ABIERTA" ? e.extra.conversacion_id : undefined;
      if (otra) {
        const seguir = sigue();
        if (seguir) contarOtraAbierta(otra);
        onReabierta(otra, seguir, seguir ? null : { id: otra, nombre, texto: `Ya hay otra conversación abierta con ${nombre}.` });
      } else if (vivo.current) {
        setTarde(e instanceof ErrorBandeja && e.codigo === "NO_SE_PUEDE_DESHACER");
        setError(mensajeDeError(e));
      } else onFallo({ id, nombre, texto: `No se pudo deshacer el cierre de la conversación de ${nombre}. ${mensajeDeError(e)}` });
    } finally {
      enVuelo.current = false;
      setOcupado(false);
    }
  }

  return (
    <div onPointerEnter={() => setMirando(true)} onPointerLeave={() => setMirando(false)} onFocus={() => setMirando(true)} onBlur={() => setMirando(false)} className={CAJA}>
      <CircleCheck aria-hidden className="size-4 shrink-0 text-ok-ink" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 wrap-anywhere">Resolviste la conversación de {nombre}</p>
        {sinEnviar && <p className="text-xs text-muted-foreground">Quedó un mensaje sin enviar.</p>}
        {error && <p className="text-xs text-bad-ink">No se pudo deshacer. {error}</p>}
      </div>
      {!tarde && (
        <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => void deshacer()}>
          {ocupado ? "Deshaciendo…" : "Deshacer"}
        </Button>
      )}
      <Cerrar onClick={onCerrar} />
    </div>
  );
}
