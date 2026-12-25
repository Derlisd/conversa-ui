"use client";

import { CircleCheck, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, fallaDe, mensajeDeError } from "@/lib/bandeja/errores";
import { desdeAca } from "@/lib/bandeja/gestos";
import type { ContadoresBandeja } from "@/lib/bandeja/tipos";
import { contarOtraAbierta, type Antes } from "./acciones";

const A_LA_VISTA_MS = 12_000;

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
  yo: string;
  antes: Antes;
  /** Quedó algo escrito en ella. */
  sinEnviar: boolean;
  /** Los de la persona; sin el dato se ofrece todo, y la API decide. */
  permisos?: ContadoresBandeja["permisos"];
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
export function Resuelta({ id, nombre, yo, antes, sinEnviar, permisos, onReabierta, onFallo, onCerrar }: Props) {
  const [mirando, setMirando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  // La API la reabre a nombre de quien deshace: después hay que devolvérsela a quien la tenía.
  const { asignado, conBot } = antes;
  const eraMia = !conBot && asignado?.id === yo;
  const puedeReabrir = asignado?.id === yo || permisos?.puede_tomar !== false;
  const puedeDevolver = conBot || permisos?.puede_reasignar !== false;
  const quien = conBot ? "el bot" : asignado ? (asignado.nombre ?? "otra persona") : null;

  /** Lo que hay que contar si no quedó como estaba. */
  async function devolver(): Promise<string | null> {
    if (eraMia || !puedeDevolver) return null;
    try {
      if (conBot) await pedir(`conversaciones/${id}/devolver-al-bot`, { metodo: "POST" });
      else await pedir(`conversaciones/${id}/asignar`, { metodo: "POST", cuerpo: { usuario_id: asignado?.id ?? null, asignado_visto: yo } });
      return null;
    } catch (e) {
      if (e instanceof ErrorBandeja && e.codigo === "CAMBIO_CONCURRENTE" && e.extra.asignado_a !== yo) return `Pero ahora la atiende ${e.extra.asignado_nombre ?? "otra persona"}.`;
      const destino = conBot ? "al bot" : quien ? `a ${quien}` : "a «Sin asignar»";
      return fallaDe(e) ? `No sabemos si volvió ${destino}: fijate quién la atiende.` : `Pero quedó a tu nombre: no se pudo devolver ${destino}.`;
    }
  }

  async function deshacer() {
    if (enVuelo.current) return;
    enVuelo.current = true;
    const sigue = desdeAca();
    setOcupado(true);
    setError(null);
    try {
      await pedir(`conversaciones/${id}/reabrir`, { metodo: "POST" });
      const falta = await devolver();
      const seguir = sigue();
      onReabierta(id, seguir, seguir && !falta ? null : { id, nombre, texto: [`Reabriste la conversación de ${nombre}.`, falta].filter(Boolean).join(" ") });
    } catch (e) {
      const otra = e instanceof ErrorBandeja && e.codigo === "HAY_OTRA_ABIERTA" ? e.extra.conversacion_id : undefined;
      if (otra) {
        const seguir = sigue();
        if (seguir) contarOtraAbierta(otra);
        onReabierta(otra, seguir, seguir ? null : { id: otra, nombre, texto: `Ya hay otra conversación abierta con ${nombre}.` });
      } else if (vivo.current) setError(mensajeDeError(e));
      else onFallo({ id, nombre, texto: `No se pudo reabrir la conversación de ${nombre}. ${mensajeDeError(e)}` });
    } finally {
      enVuelo.current = false;
      setOcupado(false);
    }
  }

  const detalles: ReactNode[] = [
    sinEnviar && "Quedó un mensaje sin enviar.",
    !puedeReabrir && "No tenés permiso para reabrirla.",
    puedeReabrir && !eraMia && !puedeDevolver && `Si deshacés, queda a tu nombre: ${quien ? `la tenía ${quien}` : "no la tenía nadie"}.`,
    puedeReabrir && antes.pospuesta && "Si deshacés, ya no queda pospuesta.",
  ].filter(Boolean);

  return (
    <div onPointerEnter={() => setMirando(true)} onPointerLeave={() => setMirando(false)} onFocus={() => setMirando(true)} onBlur={() => setMirando(false)} className={CAJA}>
      <CircleCheck aria-hidden className="size-4 shrink-0 text-ok-ink" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 wrap-anywhere">Resolviste la conversación de {nombre}</p>
        {detalles.length > 0 && <p className="text-xs text-muted-foreground">{detalles.join(" ")}</p>}
        {error && <p className="text-xs text-bad-ink">No se pudo deshacer. {error}</p>}
      </div>
      {puedeReabrir && (
        <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => void deshacer()}>
          {ocupado ? "Deshaciendo…" : "Deshacer"}
        </Button>
      )}
      <Cerrar onClick={onCerrar} />
    </div>
  );
}
