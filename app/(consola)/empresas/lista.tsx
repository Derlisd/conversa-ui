"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { Button, DataTable, EmptyState, Etiqueta, type Columna } from "@/components/ui";
import { DATO } from "../estilos";

export type FilaEmpresa = { id: string; nombre: string; slug: string; ruc: string | null; suspendida: boolean; canales: number; alta: string };

/** La tabla de empresas. Los datos ya vienen formateados del servidor: acá sólo se dibujan. */
export function ListaEmpresas({ empresas }: { empresas: FilaEmpresa[] }) {
  const router = useRouter();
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
      datos={empresas}
      getFilaId={(e) => e.id}
      menuColumnas={false}
      vacio={
        <EmptyState
          icono={<Building2 className="size-5" aria-hidden />}
          titulo="Todavía no hay ninguna empresa dada de alta."
          descripcion="Da de alta la primera para conectarle canales y personas."
          accion={{ etiqueta: "Nueva empresa", onClick: () => router.push("/empresas/nueva") }}
        />
      }
    />
  );
}
