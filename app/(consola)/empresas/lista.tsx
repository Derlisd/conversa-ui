"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2 } from "lucide-react";
import { BarraListado, Button, Campo, DataTable, EmptyState, Etiqueta, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, type Columna } from "@/components/ui";
import { DATO } from "../estilos";
import { FILTRO_EMPRESAS_VACIO, filtrarEmpresas, filtrosActivos, type CanalesEmpresa, type EstadoEmpresa, type FiltroEmpresas } from "./filtrar";

const POR_PAGINA = [20, 50, 100];

export type FilaEmpresa = { id: string; nombre: string; slug: string; ruc: string | null; suspendida: boolean; canales: number; alta: string };

/** La tabla de empresas. Los datos ya vienen formateados del servidor: acá sólo se dibujan. */
export function ListaEmpresas({ empresas }: { empresas: FilaEmpresa[] }) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<FiltroEmpresas>(FILTRO_EMPRESAS_VACIO);
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(POR_PAGINA[0]);
  // Cambiar la búsqueda o un filtro vuelve a la primera página.
  const cambiar = (parcial: Partial<FiltroEmpresas>) => {
    setFiltro((f) => ({ ...f, ...parcial }));
    setPagina(1);
  };
  const filtradas = filtrarEmpresas(empresas, filtro);
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtradas.slice((paginaActual - 1) * porPagina, paginaActual * porPagina);
  const hayFiltro = filtro.texto.trim() !== "" || filtrosActivos(filtro) > 0;
  const columnas: Columna<FilaEmpresa>[] = [
    {
      id: "empresa",
      encabezado: "Empresa",
      prioridad: 1,
      ocultable: false,
      celda: (e) => (
        <div>
          <div className="flex items-center gap-2 font-semibold text-ink">
            {e.nombre}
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
    { id: "canales", encabezado: "Canales", prioridad: 2, alinear: "derecha", celda: (e) => <span className={`${DATO} text-[12.5px]`}>{e.canales}</span> },
    { id: "alta", encabezado: "Alta", prioridad: 3, celda: (e) => <span className={`${DATO} text-[12.5px]`}>{e.alta}</span> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (e) => (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/empresas/${e.id}/canales`}>Canales</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/empresas/${e.id}/bandeja`}>Bandeja</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/empresas/${e.id}/personas`}>Dar de alta una persona</Link>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <DataTable
      etiqueta="Empresas"
      columnas={columnas}
      datos={visibles}
      getFilaId={(e) => e.id}
      menuColumnas={false}
      barra={
        empresas.length > 0 ? (
          <BarraListado
            busqueda={{ valor: filtro.texto, onCambiar: (texto) => cambiar({ texto }), placeholder: "Buscar por nombre, identificador o RUC", etiqueta: "Buscar empresas" }}
            filtros={
              <div className="flex flex-col gap-3">
                <Campo etiqueta="Estado">
                  <Select value={filtro.estado} onValueChange={(v) => cambiar({ estado: v as EstadoEmpresa })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas</SelectItem>
                      <SelectItem value="activas">Activas</SelectItem>
                      <SelectItem value="suspendidas">Suspendidas</SelectItem>
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo etiqueta="Canales">
                  <Select value={filtro.canales} onValueChange={(v) => cambiar({ canales: v as CanalesEmpresa })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas</SelectItem>
                      <SelectItem value="con">Con canales</SelectItem>
                      <SelectItem value="sin">Sin canales</SelectItem>
                    </SelectContent>
                  </Select>
                </Campo>
              </div>
            }
            filtrosActivos={filtrosActivos(filtro)}
            onLimpiar={() => cambiar({ estado: "todas", canales: "todas" })}
            conteo={hayFiltro ? `${filtradas.length} de ${empresas.length}` : `${empresas.length} empresas`}
          />
        ) : undefined
      }
      paginacion={{ pagina: paginaActual, totalPaginas, onCambiar: setPagina }}
      filasPorPagina={{ valor: porPagina, opciones: POR_PAGINA, alCambiar: (n) => { setPorPagina(n); setPagina(1); } }}
      vacio={
        empresas.length > 0 ? (
          <EmptyState
            icono={<Building2 className="size-5" aria-hidden />}
            titulo="Ninguna empresa coincide con la búsqueda."
            descripcion="Probá con otro nombre o RUC, o limpiá los filtros."
            accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => cambiar(FILTRO_EMPRESAS_VACIO) }}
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
