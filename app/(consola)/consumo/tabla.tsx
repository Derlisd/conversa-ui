"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChartColumn } from "lucide-react";
import { BarraListado, Button, Campo, DataTable, EmptyState, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, cn, type Columna } from "@/components/ui";
import { nivelDeTecho } from "@/lib/alertas";
import { formatearNumero } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import type { FilaConsumo } from "@/lib/operador";
import { DATO } from "../estilos";
import { useListado } from "@/componentes/usar-listado";
import { CONFIG_CONSUMO, ETIQUETA_NIVEL, NIVELES } from "./config";

const TODOS = "todos";

/** Una barra chica por fila. Sin techo (`null` o `0`) no dibuja barra: una al 0 % diría «no consumió nada». */
function Uso({ fila }: { fila: FilaConsumo }) {
  const pct = fila.porcentaje_techo;
  if (pct === null || !fila.techo_mensual) return <span className="text-xs text-muted-foreground">Sin techo</span>;
  const nivel = nivelDeTecho(pct);
  const ancho = Math.min(pct, 100);
  return (
    <div className="grid min-w-32 gap-1">
      <div
        data-nivel={nivel ?? undefined}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={`Consumo del techo mensual de ${fila.nombre}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ancho}
        aria-valuetext={`${pct}%`}
      >
        <span className={cn("block h-full rounded-full", nivel === "alta" ? "bg-bad" : nivel === "media" ? "bg-warn" : "bg-ok")} style={{ width: `${ancho}%` }} />
      </div>
      <div className={cn(DATO, "text-[11.5px] text-muted-foreground")}>{pct}%</div>
    </div>
  );
}

/** El consumo del mes de cada empresa, paginado, con búsqueda, filtro de nivel y orden en el servidor. */
export function TablaConsumo({ filas, consulta, total }: { filas: FilaConsumo[]; consulta: Consulta; total: number }) {
  const router = useRouter();
  const lista = useListado({ ruta: "/consumo", consulta, total, config: CONFIG_CONSUMO });
  const columnas: Columna<FilaConsumo>[] = [
    {
      id: "empresa",
      encabezado: "Empresa",
      prioridad: 1,
      ocultable: false,
      orden: "nombre",
      celda: (f) => (
        <div>
          <div className="font-semibold text-ink">{f.nombre}</div>
          <div className="font-mono text-xs text-muted-foreground">{f.slug}</div>
        </div>
      ),
    },
    { id: "enviados", encabezado: "Enviados (este mes)", prioridad: 1, alinear: "derecha", orden: "enviados_mes", celda: (f) => <span className={`${DATO} text-[12.5px]`}>{formatearNumero(f.enviados_mes)}</span> },
    {
      id: "techo",
      encabezado: "Techo mensual",
      prioridad: 2,
      alinear: "derecha",
      celda: (f) => (f.techo_mensual ? <span className={`${DATO} text-[12.5px]`}>{formatearNumero(f.techo_mensual)}</span> : <span className="text-muted-foreground">—</span>),
    },
    { id: "uso", encabezado: "Uso del techo", prioridad: 2, orden: "porcentaje_techo", celda: (f) => <Uso fila={f} /> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (f) => (
        <Button asChild variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>
          <Link href={`/consumo?empresa=${f.tenant_id}`}>
            Ver y cambiar el techo<span className="sr-only"> ({f.nombre})</span>
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <DataTable
      etiqueta="Consumo por empresa"
      columnas={columnas}
      datos={filas}
      getFilaId={(f) => f.tenant_id}
      menuColumnas={false}
      cargando={lista.pendiente}
      total={total}
      onFilaClick={(f) => router.push(`/consumo?empresa=${f.tenant_id}`)}
      barra={
        <BarraListado
          busqueda={lista.busqueda("Buscar por nombre o identificador", "Buscar empresas")}
          filtrosSinJs={[{ nombre: "nivel", etiqueta: "Uso del techo", valor: consulta.filtros.nivel, opciones: NIVELES.map((n) => ({ valor: n, etiqueta: ETIQUETA_NIVEL[n] })) }]}
          filtros={
            <Campo etiqueta="Uso del techo">
              <Select value={consulta.filtros.nivel ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { nivel: v === TODOS ? undefined : v } })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {NIVELES.map((n) => (
                    <SelectItem key={n} value={n}>
                      {ETIQUETA_NIVEL[n]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          }
          filtrosActivos={Object.keys(consulta.filtros).length}
          onLimpiar={() => lista.ir({ filtros: { nivel: undefined } })}
          conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} empresas`}
        />
      }
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      orden={lista.orden}
      vacio={
        total > 0 ? (
          <EmptyState
            icono={<ChartColumn className="size-5" aria-hidden />}
            titulo="Esta página está vacía."
            descripcion="Te pasaste del final de la lista: volvé a la primera página."
            accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }}
          />
        ) : hayBusqueda(consulta) ? (
          <EmptyState
            icono={<ChartColumn className="size-5" aria-hidden />}
            titulo="Ninguna empresa coincide con la búsqueda."
            descripcion="Probá con otro nombre o limpiá el filtro."
            accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push("/consumo") }}
          />
        ) : (
          <EmptyState icono={<ChartColumn className="size-5" aria-hidden />} titulo="Todavía no hay ninguna empresa dada de alta." />
        )
      }
    />
  );
}
