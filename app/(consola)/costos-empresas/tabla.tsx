"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coins } from "lucide-react";
import { BarraListado, Button, Campo, DataTable, EmptyState, Etiqueta, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type Columna } from "@/components/ui";
import { Importe } from "@/componentes/importe";
import { useListado } from "@/componentes/usar-listado";
import { CONFIG_COSTOS_EMPRESAS, FILTROS_COSTOS, type FilaCostosEmpresa } from "@/lib/costos-operador";
import { formatearNumero } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { DATO } from "../estilos";

const TODOS = "todos";
const RUTA = "/costos-empresas";
/** Lo que se filtra, sin el mes (el mes se elige aparte y no cuenta como filtro activo). */
const filtrosActivos = (c: Consulta) => Object.keys(c.filtros).filter((k) => k !== "mes").length;

export const hrefDeDetalle = (tenantId: string, mes: string) => `/empresas/${tenantId}/costos?mes=${mes}`;

/** Una empresa por fila, con lo que le cuesta a Novasis, lo que se le vende y el margen. Todo lo que se filtra, ordena y pagina lo hace la API. */
export function TablaCostosEmpresas({ filas, consulta, total, mes }: { filas: FilaCostosEmpresa[]; consulta: Consulta; total: number; mes: string }) {
  const router = useRouter();
  const lista = useListado({ ruta: RUTA, consulta, total, config: CONFIG_COSTOS_EMPRESAS });
  const columnas: Columna<FilaCostosEmpresa>[] = [
    {
      id: "empresa",
      encabezado: "Empresa",
      prioridad: 1,
      ocultable: false,
      orden: "nombre",
      celda: (f) => (
        <Link href={hrefDeDetalle(f.tenant_id, mes)} className="font-semibold text-ink hover:underline" onClick={(e) => e.stopPropagation()}>
          {f.nombre}
        </Link>
      ),
    },
    { id: "costo", encabezado: "Costo de Novasis", prioridad: 1, alinear: "derecha", orden: "costo", celda: (f) => <Importe valor={f.costo} estimado={f.estimados > 0} /> },
    { id: "venta", encabezado: "Venta", prioridad: 2, alinear: "derecha", celda: (f) => <Importe valor={f.venta} cero="Sin venta" /> },
    { id: "margen", encabezado: "Margen", prioridad: 1, alinear: "derecha", celda: (f) => <Importe valor={f.margen} cero="Margen cero" estimado={f.estimados > 0 && f.margen !== null} /> },
    {
      id: "respuestas",
      encabezado: "Respuestas del mes",
      prioridad: 2,
      alinear: "derecha",
      orden: "usadas",
      celda: (f) => (
        <span className={`${DATO} text-[12.5px]`}>
          {formatearNumero(f.usadas)}
          {f.incluidas !== null ? ` de ${formatearNumero(f.incluidas)}` : ""}
          {f.extra_usadas > 0 ? ` (+${formatearNumero(f.extra_usadas)} extra)` : ""}
        </span>
      ),
    },
    {
      id: "alerta",
      encabezado: "Alerta",
      prioridad: 2,
      orden: "alerta",
      celda: (f) =>
        f.alerta === 100 ? <Etiqueta tono="bad">Cupo agotado</Etiqueta> : f.alerta === 80 ? <Etiqueta tono="warn">Al 80 % o más</Etiqueta> : <span className="text-muted-foreground">—</span>,
    },
    {
      id: "clave",
      encabezado: "Clave propia de IA",
      prioridad: 3,
      celda: (f) =>
        f.clave_estado === "RECHAZADA" ? <Etiqueta tono="bad">Clave rechazada</Etiqueta> : f.clave_propia ? <Etiqueta tono="ok">Con clave propia</Etiqueta> : <span className="text-muted-foreground">No</span>,
    },
    {
      id: "faltan",
      encabezado: "Datos faltantes",
      prioridad: 3,
      alinear: "derecha",
      celda: (f) => (f.sin_dato > 0 ? <Etiqueta tono="warn">{formatearNumero(f.sin_dato)} sin dato</Etiqueta> : <span className="text-muted-foreground">—</span>),
    },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (f) => (
        <Button asChild variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>
          <Link href={hrefDeDetalle(f.tenant_id, mes)}>
            Ver detalle<span className="sr-only"> ({f.nombre})</span>
          </Link>
        </Button>
      ),
    },
  ];

  const filtro = (nombre: (typeof FILTROS_COSTOS)[number]) => (
    <Campo key={nombre.nombre} etiqueta={nombre.etiqueta}>
      <Select value={consulta.filtros[nombre.nombre] ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { [nombre.nombre]: v === TODOS ? undefined : v } })}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todas</SelectItem>
          <SelectItem value="true">{nombre.si}</SelectItem>
          <SelectItem value="false">{nombre.no}</SelectItem>
        </SelectContent>
      </Select>
    </Campo>
  );
  const limpiar = () => router.push(mes === consulta.filtros.mes ? `${RUTA}?mes=${mes}` : RUTA);

  return (
    <div className="flex flex-col gap-2">
      <DataTable
        etiqueta="Costos por empresa"
        columnas={columnas}
        datos={filas}
        getFilaId={(f) => f.tenant_id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={total}
        onFilaClick={(f) => router.push(hrefDeDetalle(f.tenant_id, mes))}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Buscar por nombre, identificador o RUC", "Buscar empresas")}
            filtrosSinJs={FILTROS_COSTOS.map((n) => ({
              nombre: n.nombre,
              etiqueta: n.etiqueta,
              valor: consulta.filtros[n.nombre],
              opciones: [
                { valor: "true", etiqueta: n.si },
                { valor: "false", etiqueta: n.no },
              ],
            }))}
            filtros={FILTROS_COSTOS.map(filtro)}
            filtrosActivos={filtrosActivos(consulta)}
            onLimpiar={() => lista.ir({ filtros: { clave_propia: undefined, en_alerta: undefined, con_sin_dato: undefined } })}
            conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} empresas`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        orden={lista.orden}
        vacio={
          total > 0 ? (
            <EmptyState
              icono={<Coins className="size-5" aria-hidden />}
              titulo="Esta página está vacía."
              descripcion="Te pasaste del final de la lista: volvé a la primera página."
              accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }}
            />
          ) : consulta.q !== "" || filtrosActivos(consulta) > 0 ? (
            <EmptyState
              icono={<Coins className="size-5" aria-hidden />}
              titulo="Ninguna empresa coincide con la búsqueda."
              descripcion="Probá con otro nombre o limpiá los filtros."
              accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: limpiar }}
            />
          ) : (
            <EmptyState icono={<Coins className="size-5" aria-hidden />} titulo="Todavía no hay ninguna empresa dada de alta." />
          )
        }
      />
      <p className="text-xs text-muted-foreground">
        <b>Margen</b> = venta menos costo de Novasis. Sale «Sin dato» si algún costo del mes no tiene importe (por ejemplo, los SMS que paga el operador no traen precio),
        si la venta y el costo están en monedas distintas y falta cargar el tipo de cambio, o si no hay nada que medir. Las monedas nunca se suman entre sí.
        «(estimado)» marca los importes calculados con supuestos (zona o moneda de Meta, apertura del libro): el costo es aproximado.
      </p>
    </div>
  );
}
