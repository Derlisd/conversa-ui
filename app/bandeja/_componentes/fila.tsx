"use client";

import { AtSign, Clock, CornerUpLeft, Hand, Mic } from "lucide-react";
import { memo } from "react";
import { Avatar, Button, Checkbox, cn, Etiqueta } from "@/components/ui";
import { IconoCanal } from "@/componentes/canal";
import { DATOS_BORRADOS, datosBorrados, nombreDeConversacion, usuarioDeRed } from "@/lib/contacto";
import { formatearFecha, formatearHora } from "@/lib/formato";
import { tonoDePrioridad } from "@/lib/bandeja/lista";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { PresenciaEnFila } from "./presencia";

const ETIQUETAS_A_LA_VISTA = 3;
const BORRADO = "La persona borró este mensaje";
const SIN_TEXTO = { TEXTO: "Mensaje", ADJUNTO: "Adjunto", UBICACION: "Ubicación", OTRO: "Mensaje" } as const;

function textoUltimo(u: FilaBandeja["ultimo_mensaje"], borrada: boolean) {
  if (!u) return "Sin mensajes";
  if (u.borrado) return borrada ? DATOS_BORRADOS : BORRADO;
  if (u.es_audio) {
    return (
      <>
        <Mic aria-hidden className="mr-1 inline size-3 align-[-2px]" />
        {u.texto ? <span className="sr-only">Audio: </span> : null}
        {u.texto ?? "Audio"}
      </>
    );
  }
  return u.texto ?? SIN_TEXTO[u.tipo];
}

function pospuesta(f: FilaBandeja) {
  if (f.pospuesta_hasta) return `Vuelve el ${formatearFecha(f.pospuesta_hasta).slice(0, -5)} a las ${formatearHora(new Date(f.pospuesta_hasta))}`;
  return f.pospuesta_hasta_respuesta ? "Hasta que conteste" : null;
}

type Props = {
  fila: FilaBandeja;
  abierta: boolean;
  /** Hace cuánto fue el último mensaje, ya redactado: así el reloj no redibuja las filas que no cambian. */
  hace: string;
  onAbrir(id: string): void;
  /** Solo en «Con el bot». */
  onTomar?(fila: FilaBandeja): void;
  tomando?: boolean;
  /** Sin esto no hay casilla (solo lectura). `tramo`: con Mayús, desde la última marcada. */
  onSeleccionar?(id: string, tramo: boolean): void;
  seleccionada?: boolean;
  /** Se está seleccionando: todas las casillas a la vista. */
  seleccionando?: boolean;
};

/** Memorizada: al recargar o abrir otra, las filas que no cambiaron no se vuelven a dibujar. */
export const Fila = memo(function Fila({ fila, abierta, hace, onAbrir, onTomar, tomando, onSeleccionar, seleccionada, seleccionando }: Props) {
  const nombre = nombreDeConversacion(fila);
  // Sin nombre ni teléfono, el usuario es lo único que distingue a dos clientes.
  const usuario = fila.contacto.nombre?.trim() || fila.contacto.telefono ? null : usuarioDeRed(fila.contacto);
  // Mientras ninguna persona contestó, lo que importa es lo que preguntó el cliente, no lo último que dijo el bot.
  const u = fila.entrante_pendiente ?? fila.ultimo_mensaje;
  const tenue = abierta || seleccionada ? "text-ink/75" : "text-muted-foreground";
  const sinLeer = Math.min(fila.no_leidos, 99);
  const cuando = pospuesta(fila);
  const casillaALaVista = Boolean(seleccionada || seleccionando);
  return (
    <li className={cn("group/fila relative border-b border-line/60", abierta ? "bg-primary/10" : seleccionada ? "bg-primary/5" : "hover:bg-muted")}>
      <button
        type="button"
        data-fila={fila.id}
        aria-current={abierta || undefined}
        onClick={() => onAbrir(fila.id)}
        className="flex w-full gap-2.5 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset"
      >
        <Avatar
          nombre={fila.contacto.nombre}
          aria-hidden
          className={cn(onSeleccionar && (casillaALaVista ? "invisible" : "pointer-fine:group-hover/fila:invisible pointer-fine:group-has-[[role=checkbox]:focus-visible]/fila:invisible"))}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline gap-2">
            <span className={cn("truncate text-[13px]", sinLeer ? "font-bold" : "font-semibold")}>{nombre}</span>
            {usuario && <span className={cn("min-w-0 truncate text-[11px]", tenue)}>{usuario}</span>}
            <IconoCanal tipo={fila.canal.tipo} className={cn("self-center", tenue)} />
            <PresenciaEnFila id={fila.id} />
            {fila.ultimo_mensaje_en && (
              <span className={cn("ml-auto shrink-0 text-[11px]", sinLeer ? "font-semibold text-primary" : tenue)}>{hace}</span>
            )}
          </span>
          <span className="flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-xs", sinLeer ? "font-medium text-ink" : tenue)}>
              {u?.direccion === "SALIENTE" && (
                <>
                  <CornerUpLeft aria-hidden className="mr-1 inline size-3 align-[-2px]" />
                  <span className="sr-only">Respuesta: </span>
                </>
              )}
              {textoUltimo(u, datosBorrados(fila))}
            </span>
            {sinLeer > 0 && (
              <span aria-label={`${sinLeer} sin leer`} className="grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums">
                {sinLeer}
              </span>
            )}
          </span>
          {(fila.prioridad.texto || cuando || fila.menciones_sin_leer > 0 || fila.etiquetas.length > 0 || fila.asignado) && (
            <span className="flex flex-wrap items-center gap-1.5">
              {fila.prioridad.texto && (
                <Etiqueta tono={tonoDePrioridad(fila.prioridad.motivo)} className="text-[11px] font-semibold">
                  {fila.prioridad.texto === "Esperando hace 0 min" ? "Recién" : fila.prioridad.texto}
                </Etiqueta>
              )}
              {cuando && (
                <Etiqueta tono="neutro" className="text-[11px]">
                  <Clock aria-hidden className="size-3" />
                  {cuando}
                </Etiqueta>
              )}
              {fila.menciones_sin_leer > 0 && (
                <span aria-label={`${fila.menciones_sin_leer} menciones sin leer`} className="inline-flex items-center gap-0.5 rounded-full bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-warn-ink">
                  <AtSign aria-hidden className="size-3" />
                  {fila.menciones_sin_leer}
                </span>
              )}
              {fila.etiquetas.slice(0, ETIQUETAS_A_LA_VISTA).map((e) => (
                <span key={e.id} className={cn("inline-flex max-w-32 shrink-0 items-center gap-1 rounded-full border border-line py-px pr-2 pl-1.5 text-[11px]", tenue)}>
                  {/* El color lo eligió la empresa: es un dato, no parte del tema. */}
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                  {/* El píxel de más evita que el recorte se coma el borde de la última letra. */}
                  <span className="truncate pr-px">{e.nombre}</span>
                </span>
              ))}
              {fila.etiquetas.length > ETIQUETAS_A_LA_VISTA && <span className={cn("text-[11px]", tenue)}>+{fila.etiquetas.length - ETIQUETAS_A_LA_VISTA}</span>}
              {fila.asignado && <Avatar nombre={fila.asignado.nombre} tamano="sm" className="ml-auto size-5 text-[9px]" aria-label={`Asignada a ${fila.asignado.nombre}`} />}
            </span>
          )}
        </span>
      </button>
      {/* Ocupa el lugar del avatar: a la vista al pasar el cursor, al enfocarla o mientras se selecciona; al tacto, tocar el avatar la marca. */}
      {onSeleccionar && (
        <Checkbox
          checked={Boolean(seleccionada)}
          aria-label={`Seleccionar la conversación de ${nombre}`}
          onClick={(e) => onSeleccionar(fila.id, e.shiftKey)}
          className={cn(
            "absolute top-4 left-5 size-5 after:absolute after:-inset-2",
            !casillaALaVista && "opacity-0 focus-visible:opacity-100 pointer-fine:group-hover/fila:opacity-100",
          )}
        />
      )}
      {onTomar && (
        <div className="flex justify-end px-3 pb-2">
          <Button type="button" variant="outline" size="sm" disabled={tomando} aria-label={`Tomar la conversación de ${nombre}`} onClick={() => onTomar(fila)}>
            <Hand aria-hidden />
            Tomar
          </Button>
        </div>
      )}
    </li>
  );
});
