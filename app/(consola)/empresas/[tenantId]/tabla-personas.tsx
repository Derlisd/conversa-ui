"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Users } from "lucide-react";
import { BarraListado, Campo, DataTable, EmptyState, Etiqueta, MenuAcciones, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useHidratado, type AccionMenu, type Columna } from "@/components/ui";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { AccionConDialogo } from "../../accion-con-dialogo";
import { DATO } from "../../estilos";
import { useListado } from "@/componentes/usar-listado";
import { bloquearPersona, cambiarRol, desbloquearPersona, quitarPersona, restablecerContrasena } from "./acciones-personas";
import { CONFIG_PERSONAS } from "./config";
import { SelectorRol } from "./selector-rol";

type Otra = "clave" | "bloqueo" | "quitar";

/**
 * Las acciones de una persona: «Cambiar rol» a la vista y el resto en «Más acciones». Cada diálogo vive fuera del menú (los ítems se desmontan
 * al cerrarse). Antes de hidratar se ofrecen las cuatro con su formulario real (`<details>`), como siempre. Nadie se restablece la contraseña
 * a sí mismo desde acá: esa va por «Tu cuenta».
 */
function AccionesPersona({ tenantId, p, propia }: { tenantId: string; p: FilaPersona; propia: boolean }) {
  const hidratado = useHidratado();
  const [abierta, setAbierta] = useState<Otra | null>(null);
  const cambiar = (
    <AccionConDialogo
      accion={cambiarRol.bind(null, tenantId, p.usuario_id)}
      boton="Cambiar rol"
      contexto={p.email}
      titulo="Cambiar el rol"
      mensaje={<>El rol nuevo de {p.email} rige desde su próxima acción. Una empresa siempre tiene que tener al menos un administrador.</>}
      confirmar="Cambiar el rol"
      enCurso="Cambiando…"
    >
      <SelectorRol actual={p.rol} />
    </AccionConDialogo>
  );
  const control = (id: Otra) => (hidratado ? { abierto: abierta === id, alCambiar: (a: boolean) => setAbierta(a ? id : null) } : undefined);
  const clave = (
    <AccionConDialogo
      accion={restablecerContrasena.bind(null, tenantId, p.usuario_id)}
      boton="Restablecer contraseña"
      contexto={p.email}
      titulo="Restablecer la contraseña"
      mensaje={<>Se genera una contraseña nueva para {p.email}, la anterior deja de servir y se cierran las sesiones que tenga abiertas en Novasis Conecta (la de la bandeja de Chatwoot no se cierra). Se muestra una sola vez.</>}
      confirmar="Restablecer la contraseña"
      enCurso="Restableciendo…"
      secreto={{ titulo: "Contraseña nueva", aviso: "Es la única vez que se muestra: pasásela a la persona ahora.", etiqueta: "Contraseña nueva" }}
      controlado={control("clave")}
    />
  );
  const bloqueo = (
    <AccionConDialogo
      accion={(p.bloqueada ? desbloquearPersona : bloquearPersona).bind(null, tenantId, p.usuario_id)}
      boton={p.bloqueada ? "Desbloquear" : "Bloquear"}
      contexto={p.email}
      titulo={p.bloqueada ? "Desbloquear a la persona" : "Bloquear a la persona"}
      mensaje={
        p.bloqueada ? (
          <>{p.email} vuelve a poder entrar a todas sus empresas.</>
        ) : (
          <>{p.email} no va a poder entrar a ninguna de sus empresas hasta que la desbloquees. Es un bloqueo global, no sólo de esta empresa.</>
        )
      }
      confirmar={p.bloqueada ? "Desbloquear" : "Bloquear"}
      enCurso={p.bloqueada ? "Desbloqueando…" : "Bloqueando…"}
      destructivo={!p.bloqueada}
      variante="outline"
      controlado={control("bloqueo")}
    />
  );
  const quitar = (
    <AccionConDialogo
      accion={quitarPersona.bind(null, tenantId, p.usuario_id)}
      boton="Quitar de la empresa"
      contexto={p.email}
      titulo="Quitar de la empresa"
      mensaje={<>{p.email} deja de tener acceso a esta empresa. Sus otras empresas no se tocan.</>}
      confirmar="Quitar de la empresa"
      enCurso="Quitando…"
      destructivo
      variante="outline"
      controlado={control("quitar")}
    />
  );
  if (!hidratado) {
    return (
      <div className="flex flex-col items-end gap-2">
        {cambiar}
        {propia ? null : clave}
        {bloqueo}
        {quitar}
      </div>
    );
  }
  const acciones: AccionMenu[] = [
    ...(propia ? [] : [{ id: "clave", etiqueta: "Restablecer contraseña" }]),
    { id: "bloqueo", etiqueta: p.bloqueada ? "Desbloquear" : "Bloquear" },
    { id: "quitar", etiqueta: "Quitar de la empresa", destructiva: true },
  ];
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {cambiar}
      <MenuAcciones acciones={acciones} contexto={p.email} alElegir={(id) => setAbierta(id as Otra)} />
      {propia ? null : clave}
      {bloqueo}
      {quitar}
    </div>
  );
}

export type FilaPersona = {
  usuario_id: string;
  email: string;
  rol: "ADMIN" | "AGENTE";
  alta: string;
  bloqueada: boolean;
  ultimoIngreso: string | null;
};

const TODAS = "todas";

/** Las personas de la empresa, con búsqueda, filtros y orden en el servidor y las acciones de cada fila. */
export function TablaPersonas({ tenantId, personas, consulta, total, usuarioPropio }: { tenantId: string; personas: FilaPersona[]; consulta: Consulta; total: number; usuarioPropio: string }) {
  const router = useRouter();
  const lista = useListado({ ruta: `/empresas/${tenantId}`, consulta, total, config: CONFIG_PERSONAS });
  const columnas: Columna<FilaPersona>[] = [
    {
      id: "email",
      encabezado: "Email",
      prioridad: 1,
      ocultable: false,
      orden: "email",
      celda: (p) => (
        <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          <span className="whitespace-nowrap">{p.email}</span>
          {p.bloqueada ? <Etiqueta tono="bad">Bloqueada</Etiqueta> : null}
        </div>
      ),
    },
    { id: "rol", encabezado: "Rol", prioridad: 1, orden: "rol", celda: (p) => <span className={`${DATO} text-[12.5px]`}>{p.rol}</span> },
    { id: "alta", encabezado: "Alta", prioridad: 3, orden: "alta", celda: (p) => <span className={`${DATO} whitespace-nowrap text-[12.5px]`}>{p.alta}</span> },
    {
      id: "ingreso",
      encabezado: "Último ingreso",
      prioridad: 3,
      celda: (p) => (p.ultimoIngreso ? <span className={`${DATO} whitespace-nowrap text-[12.5px]`}>{p.ultimoIngreso}</span> : <span className="text-muted-foreground">Nunca</span>),
    },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (p) => <AccionesPersona tenantId={tenantId} p={p} propia={p.usuario_id === usuarioPropio} />,
    },
  ];

  return (
    <DataTable
      etiqueta="Personas"
      columnas={columnas}
      datos={personas}
      getFilaId={(p) => p.usuario_id}
      menuColumnas={false}
      cargando={lista.pendiente}
      total={total}
      barra={
        <BarraListado
          busqueda={lista.busqueda("Buscar por email", "Buscar personas")}
          filtrosSinJs={[
            { nombre: "rol", etiqueta: "Rol", valor: consulta.filtros.rol, opciones: [{ valor: "ADMIN", etiqueta: "ADMIN" }, { valor: "AGENTE", etiqueta: "AGENTE" }] },
            { nombre: "bloqueada", etiqueta: "Bloqueada", valor: consulta.filtros.bloqueada, opciones: [{ valor: "true", etiqueta: "Bloqueadas" }, { valor: "false", etiqueta: "No bloqueadas" }] },
          ]}
          filtros={
            <div className="flex flex-col gap-3">
              <Campo etiqueta="Rol">
                <Select value={consulta.filtros.rol ?? TODAS} onValueChange={(v) => lista.ir({ filtros: { rol: v === TODAS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todos</SelectItem>
                    <SelectItem value="ADMIN">ADMIN</SelectItem>
                    <SelectItem value="AGENTE">AGENTE</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo etiqueta="Bloqueada">
                <Select value={consulta.filtros.bloqueada ?? TODAS} onValueChange={(v) => lista.ir({ filtros: { bloqueada: v === TODAS ? undefined : v } })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todas</SelectItem>
                    <SelectItem value="true">Bloqueadas</SelectItem>
                    <SelectItem value="false">No bloqueadas</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
            </div>
          }
          filtrosActivos={Object.keys(consulta.filtros).length}
          onLimpiar={() => lista.ir({ filtros: { rol: undefined, bloqueada: undefined } })}
          conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} ${total === 1 ? "persona" : "personas"}`}
        />
      }
      paginacion={lista.paginacion}
      filasPorPagina={lista.filasPorPagina}
      orden={lista.orden}
      vacio={
        total > 0 ? (
          <EmptyState
            icono={<Users className="size-5" aria-hidden />}
            titulo="Esta página está vacía."
            descripcion="Te pasaste del final de la lista: volvé a la primera página."
            accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }}
          />
        ) : hayBusqueda(consulta) ? (
          <EmptyState
            icono={<Users className="size-5" aria-hidden />}
            titulo="Ninguna persona coincide con la búsqueda."
            descripcion="Probá con otro email o limpiá los filtros."
            accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push(`/empresas/${tenantId}`) }}
          />
        ) : (
          <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Esta empresa todavía no tiene personas." descripcion="Da de alta a la primera para que pueda entrar." />
        )
      }
    />
  );
}
