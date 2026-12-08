"use client";

import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { BarraListado, DataTable, EmptyState, Etiqueta, type Columna } from "@/components/ui";
import { useListado } from "@/componentes/usar-listado";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { AccionConDialogo } from "../accion-con-dialogo";
import { DATO } from "../estilos";
import { quitarOperador } from "./acciones";
import { CONFIG_OPERADORES } from "./config";

export type FilaOperador = { usuario_id: string; email: string; alta: string | null; bloqueada: boolean };

export function TablaOperadores({ operadores, consulta, total }: { operadores: FilaOperador[]; consulta: Consulta; total: number }) {
  const router = useRouter();
  const lista = useListado({ ruta: "/operadores", consulta, total, config: CONFIG_OPERADORES });
  const columnas: Columna<FilaOperador>[] = [
    {
      id: "email",
      encabezado: "Email",
      prioridad: 1,
      ocultable: false,
      celda: (o) => (
        <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          <span className="break-all">{o.email}</span>
          {o.bloqueada ? <Etiqueta tono="bad">Bloqueada</Etiqueta> : null}
        </div>
      ),
    },
    { id: "alta", encabezado: "Alta", prioridad: 2, celda: (o) => (o.alta ? <span className={`${DATO} text-[12.5px]`}>{o.alta}</span> : <span className="text-muted-foreground">—</span>) },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (o) => (
        <div className="flex justify-end">
          <AccionConDialogo
            accion={quitarOperador.bind(null, o.usuario_id)}
            boton="Quitar como operador"
            contexto={o.email}
            titulo="Quitar como operador"
            mensaje={<>{o.email} deja de poder entrar a esta consola. Su cuenta y sus empresas no se tocan. No podés quitarte a vos mismo ni dejar la consola sin operadores.</>}
            confirmar="Quitar como operador"
            enCurso="Quitando…"
            destructivo
          />
        </div>
      ),
    },
  ];
  return (
    <DataTable
      etiqueta="Operadores"
      columnas={columnas}
      datos={operadores}
      getFilaId={(o) => o.usuario_id}
      menuColumnas={false}
      cargando={lista.pendiente}
      total={total}
      barra={<BarraListado busqueda={lista.busqueda("Buscar por email", "Buscar operadores")} conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} ${total === 1 ? "operador" : "operadores"}`} />}
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      vacio={
        hayBusqueda(consulta) ? (
          <EmptyState
            icono={<ShieldCheck className="size-5" aria-hidden />}
            titulo="Ningún operador coincide con la búsqueda."
            accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => router.push("/operadores") }}
          />
        ) : (
          <EmptyState icono={<ShieldCheck className="size-5" aria-hidden />} titulo="Todavía no hay operadores." />
        )
      }
    />
  );
}
