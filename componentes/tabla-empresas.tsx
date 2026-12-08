"use client";

import { Building2 } from "lucide-react";
import { DataTable, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { nivelDeTecho, porcentajeDeTecho, type FilaTablero } from "@/lib/alertas";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { ChipCanal } from "./chip-canal";

const DATO = "font-mono text-[12.5px] tabular-nums";

/**
 * La barra de techo. **Con techo ilimitado (`null` o `0`) dice "sin techo"** y
 * no dibuja barra: una barra al 0% diría "no consumió nada", y una al 100% (el
 * `0` leído al revés) pintaría de rojo a toda empresa sin techo.
 *
 * El umbral sale de `nivelDeTecho` (`lib/alertas.ts`), el mismo que usa la
 * alerta: no hay un segundo juego de números que pueda separarse.
 */
function Presupuesto({ fila }: { fila: FilaTablero }) {
  const pct = porcentajeDeTecho(fila.mensajes_enviados, fila.techo_mensual);
  if (pct === null) {
    return <span className="text-xs text-muted-foreground">sin techo</span>;
  }
  const nivel = nivelDeTecho(pct);
  return (
    <div className="grid min-w-32 gap-1">
      <div
        data-nivel={nivel ?? undefined}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={`Consumo del techo mensual de ${fila.nombre}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(pct, 100)}
        aria-valuetext={`${pct}%`}
      >
        <span className={cn("block h-full rounded-full", nivel === "alta" ? "bg-bad" : nivel === "media" ? "bg-warn" : "bg-ok")} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <div className={cn(DATO, "text-[11.5px] text-muted-foreground")}>
        {formatearNumero(fila.mensajes_enviados)} / {formatearNumero(fila.techo_mensual as number)}
      </div>
    </div>
  );
}

const COLUMNAS: Columna<FilaTablero>[] = [
  {
    id: "empresa",
    encabezado: "Empresa",
    prioridad: 1,
    ocultable: false,
    celda: (f) => (
      <div>
        <div className="flex items-center gap-2 font-semibold text-ink">
          {f.nombre}
          {f.estado === "SUSPENDIDO" ? <Etiqueta tono="warn">Suspendida</Etiqueta> : null}
        </div>
        {f.ruc ? <div className="font-mono text-xs text-muted-foreground">RUC {f.ruc}</div> : null}
      </div>
    ),
  },
  {
    id: "canales",
    encabezado: "Canales",
    prioridad: 2,
    celda: (f) =>
      f.canales.length === 0 ? (
        <span className="text-muted-foreground">sin canales</span>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {f.canales.map((c) => (
            <ChipCanal key={c.id} tipo={c.tipo} fallando={c.fallando} chequeo={c.chequeo} />
          ))}
        </div>
      ),
  },
  { id: "mensajes", encabezado: "Mensajes (este mes)", prioridad: 2, alinear: "derecha", celda: (f) => <span className={DATO}>{formatearNumero(f.mensajes_enviados)}</span> },
  { id: "techo", encabezado: "Techo mensual", prioridad: 2, celda: (f) => <Presupuesto fila={f} /> },
  { id: "fallados", encabezado: "Fallados (este mes)", prioridad: 3, alinear: "derecha", celda: (f) => <span className={DATO}>{formatearNumero(f.mensajes_fallados)}</span> },
  { id: "alta", encabezado: "Alta", prioridad: 3, celda: (f) => <span className={DATO}>{formatearFecha(f.creado_en)}</span> },
];

export function TablaEmpresas({ filas }: { filas: FilaTablero[] }) {
  return (
    <section aria-labelledby="titulo-empresas" className="flex flex-col gap-2">
      <h2 id="titulo-empresas" className="font-mono text-[11px] font-medium tracking-[0.13em] text-muted-foreground uppercase">
        Empresas
      </h2>
      <DataTable
        etiqueta="Empresas"
        columnas={COLUMNAS}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        vacio={<EmptyState icono={<Building2 className="size-5" aria-hidden />} titulo="Todavía no hay ninguna empresa dada de alta." />}
      />
      <p className="m-0 text-[12.5px] leading-relaxed text-muted-foreground [&_b]:font-semibold [&_b]:text-ink">
        Los <b>fallados</b> ya están contados dentro de los mensajes: es la misma cifra que muestra Consumo. Las
        alertas de arriba miran siempre las últimas 24 horas; estas columnas, lo que va del mes (el techo es mensual).
      </p>
    </section>
  );
}
