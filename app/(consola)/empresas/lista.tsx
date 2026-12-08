"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { BarraListado, Campo, DataTable, EmptyState, Etiqueta, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type Columna } from "@/components/ui";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { DATO } from "../estilos";
import { useListado } from "@/componentes/usar-listado";
import { CONFIG_EMPRESAS } from "./config";

export type FilaEmpresa = { id: string; nombre: string; slug: string; ruc: string | null; suspendida: boolean; canales: number; alta: string };

const TODAS = "todas";

/** La tabla de empresas: lo que se ve sale de la URL (el servidor ya buscó, filtró y ordenó). Cada fila lleva al detalle. */
export function ListaEmpresas({ empresas, consulta, total }: { empresas: FilaEmpresa[]; consulta: Consulta; total: number }) {
  const router = useRouter();
  const lista = useListado({ ruta: "/empresas", consulta, total, config: CONFIG_EMPRESAS });
  const filtrosPuestos = Object.keys(consulta.filtros).length;
  const columnas: Columna<FilaEmpresa>[] = [
    {
      id: "empresa",
      encabezado: "Empresa",
      prioridad: 1,
      ocultable: false,
      orden: "nombre",
      celda: (e) => (
        <div>
          <div className="flex items-center gap-2 font-semibold text-ink">
            <Link href={`/empresas/${e.id}`} className="hover:underline">
              {e.nombre}
            </Link>
            {e.suspendida ? <Etiqueta tono="warn">Suspendida</Etiqueta> : null}
          </div>
          <div className="font-mono text-xs text-muted-foreground">{e.slug}</div>
        </div>
      ),
    },
    {
      id: "ruc",
      encabezado: "RUC",
      prioridad: 2,
      celda: (e) => (e.ruc ? <span className={`${DATO} text-[12.5px]`}>{e.ruc}</span> : <span className="text-muted-foreground">—</span>),
    },
    { id: "canales", encabezado: "Canales", prioridad: 2, alinear: "derecha", orden: "canales", celda: (e) => <span className={`${DATO} text-[12.5px]`}>{e.canales}</span> },
    { id: "alta", encabezado: "Alta", prioridad: 3, orden: "creado_en", celda: (e) => <span className={`${DATO} whitespace-nowrap text-[12.5px]`}>{e.alta}</span> },
  ];

  return (
    <DataTable
      etiqueta="Empresas"
      columnas={columnas}
      datos={empresas}
      getFilaId={(e) => e.id}
      menuColumnas={false}
      cargando={lista.pendiente}
      onFilaClick={(e) => router.push(`/empresas/${e.id}`)}
      total={total}
      barra={
        <BarraListado
          busqueda={lista.busqueda("Buscar por nombre, identificador o RUC", "Buscar empresas")}
          filtrosSinJs={[
            { nombre: "estado", etiqueta: "Estado", valor: consulta.filtros.estado, opciones: [{ valor: "ACTIVO", etiqueta: "Activas" }, { valor: "SUSPENDIDO", etiqueta: "Suspendidas" }] },
            { nombre: "canales", etiqueta: "Canales", valor: consulta.filtros.canales, opciones: [{ valor: "con", etiqueta: "Con canales" }, { valor: "sin", etiqueta: "Sin canales" }] },
          ]}
          filtros={
            <div className="flex flex-col gap-3">
              <Campo etiqueta="Estado">
                <Select value={consulta.filtros.estado ?? TODAS} onValueChange={(v) => lista.ir({ filtros: { estado: v === TODAS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todas</SelectItem>
                    <SelectItem value="ACTIVO">Activas</SelectItem>
                    <SelectItem value="SUSPENDIDO">Suspendidas</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo etiqueta="Canales">
                <Select value={consulta.filtros.canales ?? TODAS} onValueChange={(v) => lista.ir({ filtros: { canales: v === TODAS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todas</SelectItem>
                    <SelectItem value="con">Con canales</SelectItem>
                    <SelectItem value="sin">Sin canales</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
            </div>
          }
          filtrosActivos={filtrosPuestos}
          onLimpiar={() => lista.ir({ filtros: { estado: undefined, canales: undefined } })}
          conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} empresas`}
        />
      }
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      orden={lista.orden}
      vacio={
        total > 0 ? (
          <EmptyState
            icono={<Building2 className="size-5" aria-hidden />}
            titulo="Esta página está vacía."
            descripcion="Te pasaste del final de la lista: volvé a la primera página."
            accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }}
          />
        ) : hayBusqueda(consulta) ? (
          <EmptyState
            icono={<Building2 className="size-5" aria-hidden />}
            titulo="Ninguna empresa coincide con la búsqueda."
            descripcion="Probá con otro nombre o RUC, o limpiá los filtros."
            accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push("/empresas") }}
          />
        ) : (
          <EmptyState
            icono={<Building2 className="size-5" aria-hidden />}
            titulo="Todavía no hay ninguna empresa dada de alta."
            descripcion="Da de alta la primera para conectarle canales y personas."
            accion={{ etiqueta: "Nueva empresa", onClick: () => router.push("/empresas/nueva") }}
          />
        )
      }
    />
  );
}
