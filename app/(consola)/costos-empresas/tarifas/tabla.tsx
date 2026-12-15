"use client";

import { useRouter } from "next/navigation";
import { Tags } from "lucide-react";
import { BarraListado, Campo, DataTable, EmptyState, Etiqueta, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type Columna } from "@/components/ui";
import { useListado } from "@/componentes/usar-listado";
import { CONFIG_TARIFAS, ETIQUETA_TIPO_TARIFA, TIPOS_TARIFA, textoMercado, textoPrecioTarifa, type Tarifa } from "@/lib/costos-operador";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { AccionConDialogo } from "../../accion-con-dialogo";
import { anularTarifa } from "../acciones";

const TODOS = "todos";
const RUTA = "/costos-empresas/tarifas";
const NOMBRE_TIPO: Record<string, string> = { IA: "IA", META: "Meta", CAMBIO: "Cambio" };

/** Las tarifas cargadas: nunca se editan; una equivocada se anula y se carga la correcta. Búsqueda, filtros y página en el servidor. */
export function TablaTarifas({ filas, consulta, total }: { filas: Tarifa[]; consulta: Consulta; total: number }) {
  const router = useRouter();
  const lista = useListado({ ruta: RUTA, consulta, total, config: CONFIG_TARIFAS });
  const columnas: Columna<Tarifa>[] = [
    { id: "tipo", encabezado: "Tipo", prioridad: 1, celda: (t) => NOMBRE_TIPO[t.tipo] ?? t.tipo },
    { id: "clave", encabezado: "Modelo, categoría o par", prioridad: 1, ocultable: false, orden: "clave", celda: (t) => <span className="font-mono text-xs">{t.clave}</span> },
    { id: "mercado", encabezado: "Mercado", prioridad: 3, celda: (t) => (t.tipo === "META" ? textoMercado(t) : <span className="text-muted-foreground">—</span>) },
    { id: "precio", encabezado: "Precio", prioridad: 1, celda: (t) => <span className="tabular-nums">{textoPrecioTarifa(t)}</span> },
    {
      id: "gratis",
      encabezado: "Gratis por mes",
      prioridad: 3,
      alinear: "derecha",
      celda: (t) => (t.gratis_por_mes === null ? <span className="text-muted-foreground">—</span> : <span className="tabular-nums">{formatearNumero(t.gratis_por_mes)}</span>),
    },
    { id: "desde", encabezado: "Vigente desde", prioridad: 2, orden: "vigente_desde", celda: (t) => formatearFecha(t.vigente_desde) },
    { id: "estado", encabezado: "Estado", prioridad: 2, celda: (t) => (t.anulada_en ? <Etiqueta tono="neutro">Anulada el {formatearFecha(t.anulada_en)}</Etiqueta> : <Etiqueta tono="ok">Vigente</Etiqueta>) },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (t) =>
        t.anulada_en ? null : (
          <AccionConDialogo
            accion={anularTarifa.bind(null, t.id)}
            boton="Anular"
            contexto={`${t.clave}, desde ${formatearFecha(t.vigente_desde)}`}
            titulo="¿Anular esta tarifa?"
            mensaje="Deja de usarse para calcular costos nuevos y para completar lo que está sin dato. Lo que ya se calculó con ella no cambia. Si la cargaste mal, anulala y cargá la correcta."
            confirmar="Anular tarifa"
            enCurso="Anulando…"
            destructivo
          />
        ),
    },
  ];
  const limpiar = () => lista.ir({ filtros: { tipo: undefined, moneda: undefined, incluir_anuladas: undefined } });
  return (
    <DataTable
      etiqueta="Tarifas cargadas"
      columnas={columnas}
      datos={filas}
      getFilaId={(t) => t.id}
      menuColumnas={false}
      cargando={lista.pendiente}
      total={total}
      barra={
        <BarraListado
          busqueda={lista.busqueda("Buscar por modelo, categoría, mercado o nota", "Buscar tarifas")}
          filtrosSinJs={[
            { nombre: "tipo", etiqueta: "Tipo", valor: consulta.filtros.tipo, opciones: TIPOS_TARIFA.map((t) => ({ valor: t, etiqueta: ETIQUETA_TIPO_TARIFA[t] })) },
            { nombre: "incluir_anuladas", etiqueta: "Anuladas", valor: consulta.filtros.incluir_anuladas, opciones: [{ valor: "true", etiqueta: "Incluir las anuladas" }] },
          ]}
          filtros={
            <>
              <Campo etiqueta="Tipo">
                <Select value={consulta.filtros.tipo ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { tipo: v === TODOS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {TIPOS_TARIFA.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ETIQUETA_TIPO_TARIFA[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
              <Campo etiqueta="Anuladas">
                <Select value={consulta.filtros.incluir_anuladas ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { incluir_anuladas: v === TODOS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Solo las vigentes</SelectItem>
                    <SelectItem value="true">Incluir las anuladas</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
            </>
          }
          filtrosActivos={Object.keys(consulta.filtros).length}
          onLimpiar={limpiar}
          conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} tarifas`}
        />
      }
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      orden={lista.orden}
      vacio={
        total > 0 ? (
          <EmptyState icono={<Tags className="size-5" aria-hidden />} titulo="Esta página está vacía." descripcion="Te pasaste del final de la lista." accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }} />
        ) : hayBusqueda(consulta) ? (
          <EmptyState icono={<Tags className="size-5" aria-hidden />} titulo="Ninguna tarifa coincide." descripcion="Probá con otra búsqueda o limpiá los filtros." accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push(RUTA) }} />
        ) : (
          <EmptyState icono={<Tags className="size-5" aria-hidden />} titulo="Todavía no hay tarifas cargadas." descripcion="Sin tarifas, los costos de IA y de Meta que no informa el proveedor quedan «Sin dato». Cargalas con el formulario de arriba." />
        )
      }
    />
  );
}
