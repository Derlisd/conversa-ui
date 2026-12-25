"use client";

import { ArrowLeft, FileStack, Search, SendHorizontal } from "lucide-react";
import { useState } from "react";
import { Button, Campo, EmptyState, ErrorState, Input, Skeleton } from "@/components/ui";
import { completar, textoDeCosto, type LecturaPlantillas } from "@/lib/bandeja/plantillas";
import type { BorradorPlantilla } from "@/lib/bandeja/redactor";
import type { Plantilla } from "@/lib/bandeja/tipos";

/** Tope de la API para cada dato. */
const LARGO_DATO = 1024;
const CATEGORIAS: Record<string, string> = { MARKETING: "Promoción", UTILITY: "Aviso", AUTHENTICATION: "Código de acceso" };

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const claveDe = (p: { nombre: string; idioma: string }) => `${p.nombre}:${p.idioma}`;

type Props = {
  lectura: LecturaPlantillas;
  /** La elegida y sus datos. Vive con el borrador de la conversación: cambiar de conversación no lo pierde. */
  borrador: BorradorPlantilla | null;
  /** Hay algo saliendo o sin resolver: no se puede cambiar. */
  ocupado: boolean;
  enviando: boolean;
  onCambiar(b: BorradorPlantilla | null): void;
  onEnviar(p: Plantilla, variables: string[]): void;
};

/** Con la ventana cerrada, lo único que se le puede mandar al cliente: elegir una plantilla aprobada y completar sus datos. */
export function SelectorPlantilla({ lectura: { plantillas, cargando, error, recargar }, borrador, ocupado, enviando, onCambiar, onEnviar }: Props) {
  const [q, setQ] = useState("");

  if (!plantillas) {
    if (cargando) {
      return (
        <div role="status" aria-label="Cargando plantillas" className="flex flex-col gap-2 p-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      );
    }
    return <ErrorState error={error} titulo="No pudimos traer las plantillas" descripcion="Puede ser un problema pasajero con el canal." onReintentar={recargar} className="py-5" />;
  }
  if (!plantillas.length) {
    return <EmptyState icono={<FileStack aria-hidden className="size-5" />} titulo="No hay plantillas para mandar" descripcion="Cuando el canal tenga una aprobada, la vas a ver acá. Mientras tanto, hay que esperar a que el cliente escriba." className="py-5" />;
  }

  const elegida = borrador && plantillas.find((p) => claveDe(p) === claveDe(borrador));
  if (elegida) {
    const variables = Array.from({ length: elegida.variables }, (_, i) => borrador.variables[i] ?? "");
    const completa = variables.every((v) => v.trim());
    return (
      <form
        className="flex max-h-[min(26rem,50dvh)] flex-col gap-3 overflow-y-auto overscroll-contain p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (completa && !ocupado) onEnviar(elegida, variables.map((v) => v.trim()));
        }}
      >
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={ocupado} onClick={() => onCambiar(null)}>
            <ArrowLeft aria-hidden />
            Elegir otra
          </Button>
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{elegida.nombre}</span>
        </div>
        {variables.length > 0 && (
          <div className="grid gap-3 @lg:grid-cols-2">
            {variables.map((v, i) => (
              <Campo key={i} etiqueta={`Dato ${i + 1}`} requerido>
                <Input
                  value={v}
                  maxLength={LARGO_DATO}
                  disabled={ocupado}
                  autoFocus={i === 0 && !v}
                  autoComplete="off"
                  // Otro contenido es otro mensaje: la clave de antes ya no sirve.
                  onChange={(e) => onCambiar({ nombre: elegida.nombre, idioma: elegida.idioma, variables: variables.map((x, j) => (j === i ? e.target.value : x)), clave: null })}
                  className="pointer-coarse:text-base"
                />
              </Campo>
            ))}
          </div>
        )}
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Así le llega al cliente</p>
          <p data-testid="vista-previa" className="w-fit max-w-full rounded-2xl rounded-br-md border border-primary/20 bg-primary/10 px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
            {completar(elegida.cuerpo, variables)}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{textoDeCosto(elegida.costo_estimado)}</p>
          <Button type="submit" size="sm" disabled={!completa || ocupado}>
            <SendHorizontal aria-hidden />
            {enviando ? "Enviando…" : "Enviar plantilla"}
          </Button>
        </div>
      </form>
    );
  }

  const buscado = normalizar(q.trim());
  const visibles = plantillas.filter((p) => normalizar(`${p.nombre} ${p.cuerpo}`).includes(buscado));
  return (
    <div className="flex flex-col gap-2 p-3">
      <p className="text-xs text-muted-foreground">Pasaron más de 24 horas desde el último mensaje del cliente: solo se le puede mandar una plantilla aprobada.</p>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label="Buscar plantilla" placeholder="Buscar plantilla" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9 pointer-coarse:text-base" />
      </div>
      {!visibles.length && <p className="py-3 text-center text-sm text-muted-foreground">Ninguna plantilla coincide</p>}
      <ul aria-label="Plantillas" className="flex max-h-[min(16rem,35dvh)] flex-col gap-1.5 overflow-y-auto overscroll-contain">
        {visibles.map((p) => (
          <li key={claveDe(p)}>
            <button
              type="button"
              onClick={() => onCambiar({ nombre: p.nombre, idioma: p.idioma, variables: Array.from({ length: p.variables }, () => ""), clave: null })}
              className="flex w-full flex-col gap-1 rounded-lg border border-line px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 truncate font-mono text-xs font-medium">{p.nombre}</span>
                <span className="text-xs text-muted-foreground">
                  {CATEGORIAS[p.categoria] ?? "Plantilla"} · {p.idioma} · {textoDeCosto(p.costo_estimado)}
                </span>
              </span>
              <span className="line-clamp-2 text-sm break-words">{p.cuerpo}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
