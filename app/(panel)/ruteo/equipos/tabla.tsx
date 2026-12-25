"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Users } from "lucide-react";
import { BarraListado, Button, DataTable, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogoConfirmar, EmptyState, Etiqueta, Nota, type Columna } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { useListado } from "@/componentes/usar-listado";
import type { EstadoAccion } from "@/lib/formulario";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import type { Equipo, PersonaOpcion, Pagina } from "@/lib/ruteo-tipos";
import { usePersona } from "../../persona";
import { Seleccion } from "../campos";
import { crearDesdePlantillaAction, crearEquipoAction, editarEquipoAction, eliminarEquipoAction } from "./acciones";
import { CONFIG_EQUIPOS, RUTA_EQUIPOS } from "./consulta";
import { FormularioEquipo } from "./formulario";

export function TablaEquipos({ lectura, consulta, personas, totalPersonas = personas.length }: { lectura: Pagina<Equipo>; consulta: Consulta; personas: PersonaOpcion[]; totalPersonas?: number }) {
  const router = useRouter();
  const persona = usePersona();
  const lista = useListado({ ruta: RUTA_EQUIPOS, consulta, total: lectura.total, config: CONFIG_EQUIPOS });
  const [editando, setEditando] = useState<Equipo | "nuevo" | null>(null);
  const [borrando, setBorrando] = useState<Equipo | null>(null);
  const [errorBorrar, setErrorBorrar] = useState<EstadoAccion>({});
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();

  const columnas: Columna<Equipo>[] = [
    {
      id: "nombre",
      encabezado: "Equipo",
      prioridad: 1,
      ocultable: false,
      orden: "nombre",
      celda: (e) => (
        <div className="flex flex-col gap-0.5 whitespace-normal">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            {e.nombre}
            {!e.activo ? <Etiqueta tono="neutro">Inactivo</Etiqueta> : null}
            {e.ignora_duenio ? <Etiqueta tono="info">Ignora al dueño</Etiqueta> : null}
          </span>
          <code className="text-xs text-muted-foreground">{e.clave}</code>
          {e.descripcion_bot ? <span className="text-xs text-muted-foreground">{e.descripcion_bot}</span> : null}
        </div>
      ),
    },
    {
      id: "miembros",
      encabezado: "Miembros",
      prioridad: 2,
      celda: (e) =>
        e.miembros.length === 0 ? (
          <Etiqueta tono="warn">Sin miembros</Etiqueta>
        ) : (
          <ul className="flex flex-col gap-0.5 text-xs whitespace-normal">
            {e.miembros.map((m) => (
              <li key={m.usuario_id} className="break-all">
                {m.email}
                {!m.con_chatwoot ? <span className="text-warn-ink"> (sin bandeja)</span> : null}
              </li>
            ))}
          </ul>
        ),
    },
    {
      id: "chatwoot",
      encabezado: "Chatwoot",
      prioridad: 3,
      celda: (e) => <Etiqueta tono={e.sincronizado ? "ok" : "warn"}>{e.sincronizado ? "Sincronizado" : "Pendiente"}</Etiqueta>,
    },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (e) => (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" aria-label={`Editar ${e.nombre}`} onClick={() => setEditando(e)}>
            Editar
          </Button>
          <Button type="button" variant="outline" size="sm" aria-label={`Eliminar ${e.nombre}`} onClick={() => { setErrorBorrar({}); setBorrando(e); }}>
            Eliminar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {aviso.error ? <Nota tono="bad"><TextoDeError estado={aviso} /></Nota> : null}
      {aviso.hecho ? (
        <div role="status">
          <Nota tono="ok">{aviso.hecho}</Nota>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => setEditando("nuevo")}>
          Nuevo equipo
        </Button>
        <Button type="button" variant="outline" disabled={enviando} onClick={() => iniciar(async () => setAviso(await crearDesdePlantillaAction(persona)))}>
          {enviando ? "Creando…" : "Crear los equipos de mi rubro"}
        </Button>
      </div>
      <DataTable
        etiqueta="Equipos"
        columnas={columnas}
        datos={lectura.items}
        getFilaId={(e) => e.id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={lectura.total}
        orden={lista.orden}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Buscar por nombre o clave", "Buscar equipos")}
            filtros={
              <Seleccion aria-label="Estado del equipo" value={consulta.filtros.activo ?? ""} onChange={(e) => lista.ir({ filtros: { activo: e.target.value } })}>
                <option value="">Todos</option>
                <option value="true">Activos</option>
                <option value="false">Inactivos</option>
              </Seleccion>
            }
            filtrosActivos={consulta.filtros.activo ? 1 : 0}
            onLimpiar={() => router.push(RUTA_EQUIPOS)}
            conteo={`${lectura.total} ${lectura.total === 1 ? "equipo" : "equipos"}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        vacio={
          hayBusqueda(consulta) ? (
            <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Ningún equipo coincide con la búsqueda." accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => router.push(RUTA_EQUIPOS) }} />
          ) : (
            <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Todavía no hay equipos." descripcion="Podés crear los de tu rubro con un clic o armar uno a mano." />
          )
        }
      />
      <Dialog open={editando !== null} onOpenChange={(a) => !a && setEditando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editando === "nuevo" ? "Nuevo equipo" : "Editar equipo"}</DialogTitle>
            <DialogDescription>Los cambios llegan a Chatwoot en unos segundos.</DialogDescription>
          </DialogHeader>
          {editando ? (
            <FormularioEquipo
              key={editando === "nuevo" ? "nuevo" : editando.id}
              equipo={editando === "nuevo" ? undefined : editando}
              personas={personas}
              totalPersonas={totalPersonas}
              accion={editando === "nuevo" ? crearEquipoAction.bind(null, persona) : editarEquipoAction.bind(null, persona, editando.id)}
              alTerminar={() => setEditando(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <DialogoConfirmar
        abierto={borrando !== null}
        titulo="Eliminar el equipo"
        mensaje={borrando ? `El equipo ${borrando.nombre} se borra, y deja de ser el equipo por defecto o el respaldo de quien lo tenía. Las conversaciones que ya tiene siguen donde están.` : ""}
        textoConfirmar="Eliminar el equipo"
        textoEnviando="Eliminando…"
        destructivo
        enviando={enviando}
        error={errorBorrar.error && <TextoDeError estado={errorBorrar} />}
        confirmarBloqueado={errorBorrar.recargar}
        onCerrar={() => setBorrando(null)}
        onConfirmar={() => {
          if (!borrando) return;
          const id = borrando.id;
          iniciar(async () => {
            const r = await eliminarEquipoAction(persona, id);
            if (r.error) setErrorBorrar(r);
            else {
              setBorrando(null);
              setAviso(r);
            }
          });
        }}
      />
    </div>
  );
}
