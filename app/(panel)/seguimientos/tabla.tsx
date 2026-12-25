"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { BarraListado, CLASES_TONO, Campo, DataTable, DialogoConfirmar, EmptyState, Etiqueta, MenuAcciones, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, cn, type Columna } from "@/components/ui";
import { useListado } from "@/componentes/usar-listado";
import { formatearFecha, formatearHora } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { CONFIG_SEGUIMIENTOS, MOTIVOS_FILTRO, NOMBRE_RESULTADOS, RESULTADOS, nombreDeMotivo, nombreDeResultado, tonoDeResultado, type FilaSeguimiento } from "@/lib/seguimiento";
import { ConfirmarSinJs, useHidratado } from "../confirmar-sin-js";
import { usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { cancelarSeguimientoAction } from "./acciones";
import { DialogoDePermiso, PermisoSinJs } from "./marketing";

const TODOS = "todos";
const CONSECUENCIA = "No va a salir ningún mensaje más de este recordatorio. El cliente no se entera y no se puede deshacer.";
const ESTADOS = [
  { valor: "ACTIVO", etiqueta: "Programados" },
  { valor: "CERRADO", etiqueta: "Terminados" },
];

const fechaHora = (iso: string) => `${formatearFecha(iso)} ${formatearHora(new Date(iso))}`;

/** Los recordatorios con búsqueda, filtros, orden y página en el servidor (el estado vive en la URL) y «Cancelar» con confirmación. */
export function TablaSeguimientos({ filas, total, consulta, soloLectura = false }: { filas: FilaSeguimiento[]; total: number; consulta: Consulta; soloLectura?: boolean }) {
  const router = useRouter();
  const hidratado = useHidratado();
  const lista = useListado({ ruta: "/seguimientos", consulta, total, config: CONFIG_SEGUIMIENTOS });
  const persona = usePersona();
  const { region, ...c } = useConfirmarFila<FilaSeguimiento>(cancelarSeguimientoAction, "Cancelamos el recordatorio.");
  const [permiso, setPermiso] = useState<{ id: string; nombre: string } | null>(null);
  const [permisoAbierto, setPermisoAbierto] = useState(false);
  // El botón «Acciones» que abrió el diálogo: al cerrarse (sin resultado que anunciar) el foco vuelve ahí, no a `<body>`.
  const disparador = useRef<HTMLElement | null>(null);
  const devolverFoco = (e: Event) => {
    if (e.defaultPrevented || !disparador.current?.isConnected) return;
    e.preventDefault();
    disparador.current.focus();
  };
  const nombreDe = (f: FilaSeguimiento) => f.contacto.nombre?.trim() || f.contacto.telefono;

  const columnas: Columna<FilaSeguimiento>[] = [
    {
      id: "contacto",
      encabezado: "Cliente",
      prioridad: 1,
      ocultable: false,
      orden: "contacto",
      celda: (f) => (
        <div className="flex min-w-[180px] flex-col">
          <span className="font-semibold text-ink">{nombreDe(f)}</span>
          {f.contacto.nombre?.trim() ? <span className="text-xs text-muted-foreground tabular-nums">{f.contacto.telefono}</span> : null}
        </div>
      ),
    },
    { id: "motivo", encabezado: "Motivo", prioridad: 1, orden: "motivo", celda: (f) => <span className="inline-block min-w-[140px] whitespace-nowrap">{nombreDeMotivo(f.motivo)}</span> },
    {
      id: "estado",
      encabezado: "Estado",
      prioridad: 1,
      celda: (f) =>
        f.estado === "ACTIVO" ? <Etiqueta tono="info">Programado</Etiqueta> : <Etiqueta tono={tonoDeResultado(f.resultado)}>{nombreDeResultado(f.resultado)}</Etiqueta>,
    },
    { id: "enviados", encabezado: "Enviados", prioridad: 3, alinear: "derecha", celda: (f) => <span className="tabular-nums">{f.intentos_enviados}</span> },
    { id: "proximo", encabezado: "Próximo envío", prioridad: 2, orden: "proximo_en", celda: (f) => (f.proximo_en ? <span className="whitespace-nowrap tabular-nums">{fechaHora(f.proximo_en)}</span> : <span className="text-muted-foreground">—</span>) },
    { id: "creado", encabezado: "Creado", prioridad: 3, orden: "creado_en", celda: (f) => <span className="inline-block max-w-[5.5rem] tabular-nums">{fechaHora(f.creado_en)}</span> },
    { id: "compra", encabezado: "Compra", prioridad: 3, celda: (f) => (f.compra_codigo ? <span className="tabular-nums">{f.compra_codigo}</span> : <span className="text-muted-foreground">—</span>) },
    ...(soloLectura
      ? []
      : [
          {
            id: "acciones",
            encabezado: <span className="sr-only">Acciones</span>,
            prioridad: 1 as const,
            ocultable: false,
            fija: true,
            alinear: "derecha" as const,
            celda: (f: FilaSeguimiento) => {
              const acciones = [...(f.estado === "ACTIVO" ? [{ id: "cancelar", etiqueta: "Cancelar recordatorio", destructiva: true }] : []), ...(f.contacto_id ? [{ id: "permiso", etiqueta: "Permiso y bajas" }] : [])];
              if (!hidratado) {
                return (
                  <div className="flex flex-col items-end gap-2">
                    {f.estado === "ACTIVO" ? <ConfirmarSinJs etiqueta="Cancelar" consecuencia={CONSECUENCIA} confirmar="Sí, cancelar" enCurso="Cancelando…" accion={cancelarSeguimientoAction.bind(null, persona, f.id)} /> : null}
                    {f.contacto_id ? <PermisoSinJs contactoId={f.contacto_id} /> : null}
                  </div>
                );
              }
              if (acciones.length === 0) return null;
              return (
                <MenuAcciones
                  etiqueta="Acciones"
                  contexto={nombreDe(f)}
                  acciones={acciones}
                  alElegir={(id, boton) => {
                    disparador.current = boton;
                    if (id === "cancelar") c.abrir(f);
                    else if (f.contacto_id) {
                      setPermiso({ id: f.contacto_id, nombre: nombreDe(f) });
                      setPermisoAbierto(true);
                    }
                  }}
                />
              );
            },
          },
        ]),
  ];

  const filtro = (nombre: string) => consulta.filtros[nombre];
  return (
    <div id="lista" className="flex scroll-mt-4 flex-col gap-3">
      {c.resultado ? (
        <div ref={region} role="status" tabIndex={-1} className={cn("rounded-xl px-3 py-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", CLASES_TONO.ok)}>
          {c.resultado}
        </div>
      ) : null}
      <DataTable
        etiqueta="Recordatorios"
        columnas={columnas}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={total}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Nombre o teléfono", "Buscar recordatorios por nombre, número completo o últimos 4 dígitos")}
            filtrosSinJs={[
              { nombre: "estado", etiqueta: "Estado", valor: filtro("estado"), opciones: ESTADOS },
              { nombre: "motivo", etiqueta: "Motivo", valor: filtro("motivo"), opciones: MOTIVOS_FILTRO.map((m) => ({ valor: m, etiqueta: nombreDeMotivo(m) })) },
              { nombre: "resultado", etiqueta: "Cómo terminó", valor: filtro("resultado"), opciones: RESULTADOS.map((r) => ({ valor: r, etiqueta: NOMBRE_RESULTADOS[r] })) },
            ]}
            filtros={
              <div className="flex flex-col gap-3">
                <Campo etiqueta="Estado">
                  <Select value={filtro("estado") ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { estado: v === TODOS ? undefined : v } })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TODOS}>Todos</SelectItem>
                      {ESTADOS.map((e) => <SelectItem key={e.valor} value={e.valor}>{e.etiqueta}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo etiqueta="Motivo">
                  <Select value={filtro("motivo") ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { motivo: v === TODOS ? undefined : v } })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TODOS}>Todos</SelectItem>
                      {MOTIVOS_FILTRO.map((m) => <SelectItem key={m} value={m}>{nombreDeMotivo(m)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo etiqueta="Cómo terminó">
                  <Select value={filtro("resultado") ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { resultado: v === TODOS ? undefined : v } })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TODOS}>Todos</SelectItem>
                      {RESULTADOS.map((r) => <SelectItem key={r} value={r}>{NOMBRE_RESULTADOS[r]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
              </div>
            }
            filtrosActivos={Object.keys(consulta.filtros).length}
            onLimpiar={() => lista.ir({ filtros: { estado: undefined, motivo: undefined, resultado: undefined } })}
            conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} ${total === 1 ? "recordatorio" : "recordatorios"}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        orden={lista.orden}
        vacio={
          total > 0 ? (
            <EmptyState icono={<BellRing className="size-5" aria-hidden />} titulo="Esta página está vacía." descripcion="Te pasaste del final de la lista: volvé a la primera página." accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }} />
          ) : hayBusqueda(consulta) ? (
            <EmptyState
              icono={<BellRing className="size-5" aria-hidden />}
              titulo="Ningún recordatorio coincide con la búsqueda."
              descripcion="Probá con otro nombre, con el número completo (con código de país) o con los últimos 4 dígitos. Un pedazo del número no alcanza."
              accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push("/seguimientos") }}
            />
          ) : (
            <EmptyState icono={<BellRing className="size-5" aria-hidden />} titulo="Todavía no hay recordatorios." descripcion="Aparecen cuando un cliente deja un carrito sin terminar o dice que lo va a pensar, con el recordatorio encendido." />
          )
        }
      />
      {soloLectura ? null : <DialogoDePermiso contacto={permiso} abierto={permisoAbierto} alCambiar={setPermisoAbierto} alCerrarFoco={devolverFoco} />}
      {c.fila ? (
        <DialogoConfirmar
          key={c.fila.id}
          abierto={c.abierto}
          destructivo
          titulo={`Cancelar el recordatorio de ${nombreDe(c.fila)}`}
          mensaje={CONSECUENCIA}
          textoConfirmar="Sí, cancelar"
          textoEnviando="Cancelando…"
          enviando={c.enviando}
          error={c.error}
          confirmarBloqueado={c.bloqueado}
          onConfirmar={c.confirmar}
          onCerrar={c.cerrar}
          alCerrarFoco={(e) => {
            c.alCerrarFoco(e);
            devolverFoco(e);
          }}
        />
      ) : null}
    </div>
  );
}
