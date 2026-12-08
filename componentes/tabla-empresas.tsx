"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { BarraListado, DataTable, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { nivelDeTecho, porcentajeDeTecho, type FilaTablero } from "@/lib/alertas";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { ChipCanal } from "./chip-canal";
import { useListado } from "./usar-listado";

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
        <div className="font-mono text-xs text-muted-foreground">
          {f.slug}
          {f.ruc ? ` · RUC ${f.ruc}` : ""}
        </div>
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
  { id: "alta", encabezado: "Alta", prioridad: 3, celda: (f) => <span className={`${DATO} whitespace-nowrap`}>{formatearFecha(f.creado_en)}</span> },
];

/** La peor alerta de cada empresa de la página (id de empresa -> severidad): la tabla la marca en su fila. */
export type Atencion = Record<string, "alta" | "media">;

const columnaAtencion = (atencion: Atencion): Columna<FilaTablero> => ({
  id: "atencion",
  encabezado: "Atención",
  prioridad: 1,
  celda: (f) => {
    const a = atencion[f.id];
    return a ? <Etiqueta tono={a === "alta" ? "bad" : "warn"}>{a === "alta" ? "Urgente" : "Revisar"}</Etiqueta> : <span className="text-muted-foreground">—</span>;
  },
});

type Extra = {
  barra?: ReactNode;
  paginacion?: { pagina: number; totalPaginas: number; onCambiar: (pagina: number) => void; href?: (pagina: number) => string };
  filasPorPagina?: { valor: number; opciones: number[]; alCambiar: (n: number) => void };
  total?: number;
  cargando?: boolean;
  vacio?: ReactNode;
};

const VACIO = <EmptyState icono={<Building2 className="size-5" aria-hidden />} titulo="Todavía no hay ninguna empresa dada de alta." />;

function Tabla({ filas, atencion, barra, paginacion, filasPorPagina, total, cargando, vacio = VACIO }: { filas: FilaTablero[]; atencion?: Atencion } & Extra) {
  return (
    <section aria-labelledby="titulo-empresas" className="flex flex-col gap-2">
      <h2 id="titulo-empresas" className="font-mono text-[11px] font-medium tracking-[0.13em] text-muted-foreground uppercase">
        Empresas
      </h2>
      <DataTable
        etiqueta="Empresas"
        columnas={atencion ? [...COLUMNAS.slice(0, 1), columnaAtencion(atencion), ...COLUMNAS.slice(1)] : COLUMNAS}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        barra={barra}
        paginacion={paginacion}
        filasPorPagina={filasPorPagina}
        total={total}
        cargando={cargando}
        vacio={vacio}
      />
      <p className="m-0 text-[12.5px] leading-relaxed text-muted-foreground [&_b]:font-semibold [&_b]:text-ink">
        Los <b>fallados</b> ya están contados dentro de los mensajes: es la misma cifra que muestra Consumo. Las
        alertas miran siempre las últimas 24 horas; estas columnas, lo que va del mes (el techo es mensual).
      </p>
    </section>
  );
}

/** La tabla sin paginar (todas las filas que se le pasan). */
export function TablaEmpresas({ filas }: { filas: FilaTablero[] }) {
  return <Tabla filas={filas} />;
}

/** La tabla de «Hoy»: paginada en el servidor, con búsqueda en la URL (las empresas con alertas vienen primero). */
export function TablaEmpresasPaginada({ filas, consulta, total, atencion }: { filas: FilaTablero[]; consulta: Consulta; total: number; atencion?: Atencion }) {
  const router = useRouter();
  const lista = useListado({ ruta: "/hoy", consulta, total });
  const buscando = hayBusqueda(consulta);
  return (
    <Tabla
      filas={filas}
      atencion={atencion}
      total={total}
      cargando={lista.pendiente}
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      barra={<BarraListado busqueda={lista.busqueda("Buscar por nombre, identificador o RUC", "Buscar empresas")} conteo={buscando ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} empresas`} />}
      vacio={
        buscando ? (
          <EmptyState
            icono={<Building2 className="size-5" aria-hidden />}
            titulo="Ninguna empresa coincide con la búsqueda."
            descripcion="Probá con otro nombre o RUC."
            accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => router.push("/hoy") }}
          />
        ) : (
          VACIO
        )
      }
    />
  );
}
