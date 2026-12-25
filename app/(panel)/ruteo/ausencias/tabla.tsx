"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CalendarOff } from "lucide-react";
import { BarraListado, Button, DataTable, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogoConfirmar, EmptyState, Etiqueta, Input, Nota, type Columna } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { useListado } from "@/componentes/usar-listado";
import { formatearFecha } from "@/lib/formato";
import type { EstadoAccion } from "@/lib/formulario";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import type { Ausencia, Pagina, PersonaOpcion } from "@/lib/ruteo-tipos";
import { usePersona } from "../../persona";
import { Seleccion } from "../campos";
import { crearAusenciaAction, editarAusenciaAction, eliminarAusenciaAction } from "./acciones";
import { CONFIG_AUSENCIAS, RUTA_AUSENCIAS } from "./consulta";
import { FormularioAusencia } from "./formulario";

/** `personas === null` = quien mira es un AGENTE: sólo ve lo suyo, y no tiene el filtro ni el selector de otras personas. */
export function TablaAusencias({ lectura, consulta, personas, totalPersonas = personas?.length ?? 0 }: { lectura: Pagina<Ausencia>; consulta: Consulta; personas: PersonaOpcion[] | null; totalPersonas?: number }) {
  const router = useRouter();
  const persona = usePersona();
  const lista = useListado({ ruta: RUTA_AUSENCIAS, consulta, total: lectura.total, config: CONFIG_AUSENCIAS });
  const [editando, setEditando] = useState<Ausencia | "nueva" | null>(null);
  const [borrando, setBorrando] = useState<Ausencia | null>(null);
  const [errorBorrar, setErrorBorrar] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const activos = ["vigentes", "usuario_id", "desde", "hasta"].filter((k) => consulta.filtros[k]).length;

  const columnas: Columna<Ausencia>[] = [
    {
      id: "persona",
      encabezado: "Persona",
      prioridad: 1,
      ocultable: false,
      celda: (a) => (
        <span className="flex flex-wrap items-center gap-2 font-semibold break-all text-ink">
          {a.usuario_email}
          {a.vigente ? <Etiqueta tono="warn">Ausente ahora</Etiqueta> : null}
        </span>
      ),
    },
    { id: "desde", encabezado: "Desde", prioridad: 1, orden: "desde", celda: (a) => formatearFecha(a.desde) },
    { id: "hasta", encabezado: "Hasta", prioridad: 1, orden: "hasta", celda: (a) => formatearFecha(a.hasta) },
    { id: "motivo", encabezado: "Motivo", prioridad: 2, celda: (a) => a.motivo ?? <span className="text-muted-foreground">—</span> },
    { id: "respaldo", encabezado: "Lo cubre", prioridad: 2, celda: (a) => (a.respaldo_email ? <span className="break-all">{a.respaldo_email}</span> : <span className="text-muted-foreground">El respaldo del vendedor o el equipo</span>) },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (a) => (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" aria-label={`Editar la ausencia de ${a.usuario_email}`} onClick={() => setEditando(a)}>
            Editar
          </Button>
          <Button type="button" variant="outline" size="sm" aria-label={`Borrar la ausencia de ${a.usuario_email}`} onClick={() => { setErrorBorrar({}); setBorrando(a); }}>
            Borrar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {personas === null ? <Nota tono="info">Acá ves y cargás tus propias ausencias. Para indicar quién te cubre, pedíselo a un administrador.</Nota> : null}
      <div>
        <Button type="button" onClick={() => setEditando("nueva")}>
          {personas === null ? "Cargar mi ausencia" : "Cargar ausencia"}
        </Button>
      </div>
      <DataTable
        etiqueta="Ausencias"
        columnas={columnas}
        datos={lectura.items}
        getFilaId={(a) => a.id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={lectura.total}
        orden={lista.orden}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Buscar por persona o motivo", "Buscar ausencias")}
            filtros={
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Estado</span>
                  <Seleccion value={consulta.filtros.vigentes ?? ""} onChange={(e) => lista.ir({ filtros: { vigentes: e.target.value } })}>
                    <option value="">Todas</option>
                    <option value="true">Ausentes ahora</option>
                    <option value="false">Pasadas o futuras</option>
                  </Seleccion>
                </label>
                {personas ? (
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Persona</span>
                    <Seleccion value={consulta.filtros.usuario_id ?? ""} onChange={(e) => lista.ir({ filtros: { usuario_id: e.target.value } })}>
                      <option value="">Todas</option>
                      {personas.map((p) => (
                        <option key={p.usuario_id} value={p.usuario_id}>
                          {p.email}
                        </option>
                      ))}
                    </Seleccion>
                  </label>
                ) : null}
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Desde el día</span>
                  <Input type="date" value={consulta.filtros.desde ?? ""} onChange={(e) => lista.ir({ filtros: { desde: e.target.value } })} />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Hasta el día</span>
                  <Input type="date" value={consulta.filtros.hasta ?? ""} onChange={(e) => lista.ir({ filtros: { hasta: e.target.value } })} />
                </label>
              </div>
            }
            filtrosActivos={activos}
            onLimpiar={() => router.push(RUTA_AUSENCIAS)}
            conteo={`${lectura.total} ${lectura.total === 1 ? "ausencia" : "ausencias"}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        vacio={
          hayBusqueda(consulta) ? (
            <EmptyState icono={<CalendarOff className="size-5" aria-hidden />} titulo="Ninguna ausencia coincide." accion={{ etiqueta: "Limpiar los filtros", onClick: () => router.push(RUTA_AUSENCIAS) }} />
          ) : (
            <EmptyState icono={<CalendarOff className="size-5" aria-hidden />} titulo="No hay ausencias cargadas." descripcion="Cargá una antes de unas vacaciones para que sus clientes vayan a quien lo cubre." />
          )
        }
      />
      <Dialog open={editando !== null} onOpenChange={(a) => !a && setEditando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editando === "nueva" ? "Cargar ausencia" : "Editar ausencia"}</DialogTitle>
            <DialogDescription>{personas === null ? "Cargás una ausencia tuya." : "Los clientes de la persona van a quien la cubre mientras dure."}</DialogDescription>
          </DialogHeader>
          {editando ? (
            <FormularioAusencia
              key={editando === "nueva" ? "nueva" : editando.id}
              ausencia={editando === "nueva" ? undefined : editando}
              personas={personas}
              totalPersonas={totalPersonas}
              accion={editando === "nueva" ? crearAusenciaAction.bind(null, persona) : editarAusenciaAction.bind(null, persona, editando.id)}
              alTerminar={() => setEditando(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <DialogoConfirmar
        abierto={borrando !== null}
        titulo="Borrar la ausencia"
        mensaje={borrando ? `Se borra la ausencia de ${borrando.usuario_email}. Si estaba en curso, vuelve a recibir conversaciones.` : ""}
        textoConfirmar="Borrar la ausencia"
        textoEnviando="Borrando…"
        destructivo
        enviando={enviando}
        error={errorBorrar.error && <TextoDeError estado={errorBorrar} />}
        confirmarBloqueado={errorBorrar.recargar}
        onCerrar={() => setBorrando(null)}
        onConfirmar={() => {
          if (!borrando) return;
          const id = borrando.id;
          iniciar(async () => {
            const r = await eliminarAusenciaAction(persona, id);
            if (r.error) setErrorBorrar(r);
            else setBorrando(null);
          });
        }}
      />
    </div>
  );
}
