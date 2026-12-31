"use client";

import { ArrowRight, Bot, Check, CornerUpLeft, Ellipsis, Mic, Zap } from "lucide-react";
import { memo, type DragEvent, type KeyboardEvent } from "react";
import { Avatar, Button, cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, Etiqueta } from "@/components/ui";
import { IconoCanal } from "@/componentes/canal";
import { nombreDeConversacion } from "@/lib/contacto";
import { textoDeAccion } from "@/lib/bandeja/accion-sugerida";
import { textoDeMonto } from "@/lib/bandeja/columnas";
import { tonoDePrioridad } from "@/lib/bandeja/lista";
import type { Etapa, Tarjeta as DatosTarjeta } from "@/lib/bandeja/tipos";
import { PresenciaEnFila } from "./presencia";

const DIA_MS = 24 * 60 * 60_000;
const SIN_TEXTO = { TEXTO: "Mensaje", ADJUNTO: "Adjunto", UBICACION: "Ubicación", OTRO: "Mensaje" } as const;

function Ultimo({ t }: { t: DatosTarjeta }) {
  const u = t.entrante_pendiente ?? t.ultimo_mensaje;
  if (!u) return "Sin mensajes";
  return (
    <>
      {u.direccion === "SALIENTE" && (
        <>
          <CornerUpLeft aria-hidden className="mr-1 inline size-3 align-[-2px]" />
          <span className="sr-only">Respuesta: </span>
        </>
      )}
      {u.es_audio && <Mic aria-hidden className="mr-1 inline size-3 align-[-2px]" />}
      {u.borrado ? "Mensaje borrado" : (u.texto ?? (u.es_audio ? "Audio" : SIN_TEXTO[u.tipo]))}
    </>
  );
}

/** Lo que queda de las 24 h para escribirle: una línea que se va vaciando. */
function VentanaRestante({ vence, ahora }: { vence: string; ahora: number }) {
  const queda = Date.parse(vence) - ahora;
  if (!(queda > 0) || queda > DIA_MS) return null;
  const horas = Math.floor(queda / 3_600_000);
  const texto = horas < 1 ? "Queda menos de 1 h para escribirle" : `Quedan ${horas} h para escribirle`;
  return (
    <span role="img" aria-label={texto} title={texto} className="absolute inset-x-0 bottom-0 block h-[3px] bg-line">
      <span className={cn("block h-full", horas < 2 ? "bg-bad" : horas < 6 ? "bg-warn" : "bg-ok/70")} style={{ width: `${Math.max((queda / DIA_MS) * 100, 3)}%` }} />
    </span>
  );
}

export type PropsTarjeta = {
  tarjeta: DatosTarjeta;
  etapaId: string;
  etapas: readonly Etapa[];
  abierta: boolean;
  /** Hace cuánto fue el último mensaje, ya redactado. */
  hace: string;
  ahora: number;
  /** Se acaba de mover sola: por qué. */
  marca?: string;
  /** Falso en solo lectura: ni menú ni arrastre. */
  puedeMover: boolean;
  /** En el teléfono no se arrastra. */
  arrastrable: boolean;
  arrastrada: boolean;
  menuAbierto: boolean;
  onMenu(id: string | null): void;
  onAbrir(id: string): void;
  onMover(id: string, destino: string): void;
  /** Hacer lo que se sugiere. */
  onHacer(id: string): void;
  onTecla(e: KeyboardEvent, id: string): void;
  onArrastre(id: string | null): void;
};

export const Tarjeta = memo(function Tarjeta({ tarjeta: t, etapaId, etapas, abierta, hace, ahora, marca, puedeMover, arrastrable, arrastrada, menuAbierto, onMenu, onAbrir, onMover, onHacer, onTecla, onArrastre }: PropsTarjeta) {
  const nombre = nombreDeConversacion(t);
  const sinLeer = Math.min(t.no_leidos, 99);
  // El importe ya va en grande: la etiqueta «Carrito Gs. …» lo diría dos veces.
  const espera = t.prioridad.motivo === "MONTO" && t.monto ? null : t.prioridad.texto === "Esperando hace 0 min" ? "Recién" : t.prioridad.texto;
  const tono = t.prioridad.motivo === "ESPERANDO" ? "warn" : tonoDePrioridad(t.prioridad.motivo);
  const { accion } = t;
  // Pasadas las 24 h la IA no puede preparar una respuesta; y recién movida, ya está en la etapa que se sugería.
  const seOfrece = puedeMover && accion && (accion.tipo === "RESPONDER" ? !t.ventana.aplica || t.ventana.abierta : accion.tipo !== "ETAPA" || accion.etapa.id !== etapaId);
  const alArrastrar = (e: DragEvent) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", t.id);
    onArrastre(t.id);
  };
  return (
    <li
      data-tarjeta={t.id}
      draggable={arrastrable || undefined}
      onDragStart={arrastrable ? alArrastrar : undefined}
      onDragEnd={arrastrable ? () => onArrastre(null) : undefined}
      className={cn(
        "group/tarjeta relative overflow-hidden rounded-xl border bg-card shadow-sm transition-[box-shadow,border-color,opacity] duration-200",
        abierta ? "border-primary ring-2 ring-primary/30" : "border-line hover:border-input hover:shadow-md",
        arrastrable && "cursor-grab active:cursor-grabbing",
        arrastrada && "opacity-40",
        marca && "border-info ring-2 ring-info/40",
      )}
    >
      {marca && (
        <p className="flex items-center gap-1.5 bg-info-soft px-3 py-1 text-[11px] font-semibold text-info-ink">
          <Zap aria-hidden className="size-3" />
          {marca}
        </p>
      )}
      {/* No es un `<button>`: Firefox no deja empezar un arrastre desde adentro de uno. */}
      <div
        role="button"
        tabIndex={0}
        data-fila={t.id}
        aria-current={abierta || undefined}
        aria-keyshortcuts={puedeMover ? "Shift+ArrowLeft Shift+ArrowRight M" : undefined}
        onClick={() => onAbrir(t.id)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return onTecla(e, t.id);
          e.preventDefault();
          if (!e.repeat) onAbrir(t.id);
        }}
        className="flex w-full flex-col gap-2 px-3 pt-2.5 pb-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-inset"
      >
        <span className={cn("flex items-center gap-2", puedeMover && "pr-7")}>
          <Avatar nombre={t.contacto.nombre} tamano="sm" aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn("truncate text-[13px] leading-tight", sinLeer ? "font-bold" : "font-semibold")}>{nombre}</span>
            <span className="flex items-center gap-1 text-[11px] leading-tight text-muted-foreground">
              <IconoCanal tipo={t.canal.tipo} className="size-3" />
              <span>{t.ultimo_mensaje_en ? hace : "sin mensajes"}</span>
              <PresenciaEnFila id={t.id} />
            </span>
          </span>
          {sinLeer > 0 && (
            <span aria-label={`${sinLeer} sin leer`} className="grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums">
              {sinLeer}
            </span>
          )}
        </span>
        <span className={cn("line-clamp-1 text-xs break-all", sinLeer ? "font-medium text-ink" : "text-muted-foreground")}>
          <Ultimo t={t} />
        </span>
        {(t.monto || espera) && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {t.monto && <strong className="font-display text-lg leading-none font-bold tracking-tight tabular-nums">{textoDeMonto(t.monto)}</strong>}
            {espera && (
              <Etiqueta tono={tono} className="ml-auto text-[11px] font-semibold">
                {espera}
              </Etiqueta>
            )}
          </span>
        )}
        {t.proxima_accion && (
          <span className="flex items-start gap-1.5 rounded-lg bg-primary/10 px-2 py-1.5 text-xs font-medium">
            <ArrowRight aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className="sr-only">Próxima acción: </span>
            <span className="line-clamp-2">{t.proxima_accion}</span>
          </span>
        )}
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {t.asignado ? (
            <>
              <Avatar nombre={t.asignado.nombre} tamano="sm" aria-hidden className="size-4 text-[8px]" />
              <span className="truncate">La atiende {t.asignado.nombre}</span>
            </>
          ) : t.estado === "BOT" ? (
            <>
              <Bot aria-hidden className="size-3.5" />
              La atiende el bot
            </>
          ) : t.estado === "CERRADA" ? (
            <>
              <Check aria-hidden className="size-3.5" />
              Cerrada
            </>
          ) : (
            "Sin asignar"
          )}
        </span>
      </div>
      {seOfrece && (
        <div className="px-3 pb-3">
          <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 w-full py-1 whitespace-normal" aria-label={`${textoDeAccion(accion)} (${nombre})`} onClick={() => onHacer(t.id)}>
            {textoDeAccion(accion)}
          </Button>
        </div>
      )}
      {puedeMover && (
        <DropdownMenu open={menuAbierto} onOpenChange={(a) => onMenu(a ? t.id : null)} modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Mover la conversación de ${nombre}`} className={cn("absolute right-1 size-7", marca ? "top-8" : "top-2")}>
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Mover a…</DropdownMenuLabel>
            {etapas.map((e) => (
              <DropdownMenuItem key={e.id} disabled={e.id === etapaId} onSelect={() => onMover(t.id, e.id)}>
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                {e.nombre}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {t.ventana.aplica && t.ventana.abierta && t.ventana.vence_en && <VentanaRestante vence={t.ventana.vence_en} ahora={ahora} />}
    </li>
  );
});
