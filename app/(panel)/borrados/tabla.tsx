"use client";

import { Eraser } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BarraListado, CLASES_TONO, Campo, DataTable, EmptyState, Etiqueta, MenuAcciones, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, cn, type Columna } from "@/components/ui";
import { CodigoDePedido } from "@/componentes/borrado/codigo-de-pedido";
import { ConfirmarBorrado } from "@/componentes/borrado/confirmar-borrado";
import { RechazarPedido } from "@/componentes/borrado/rechazar-pedido";
import { useListado } from "@/componentes/usar-listado";
import { CONFIG_BORRADOS, ESTADOS_PEDIDO, NOMBRE_ORIGEN, textoDeFalta, type Alcance, type Pedido } from "@/lib/borrado";
import { DATOS_BORRADOS, nombreDeContacto, usuarioDeRed } from "@/lib/contacto";
import { formatearFecha } from "@/lib/formato";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import { usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { confirmarBorradoAction, rechazarBorradoAction, verAlcanceAction } from "./acciones";

const TODOS = "todos";
const ESTADOS = Object.entries(ESTADOS_PEDIDO).map(([valor, e]) => ({ valor, etiqueta: e.texto }));
const ORIGENES = Object.entries(NOMBRE_ORIGEN).map(([valor, etiqueta]) => ({ valor, etiqueta }));
const ORDENES = [
  { valor: "recibido", etiqueta: "Fecha del pedido" },
  { valor: "resuelto", etiqueta: "Fecha de la decisión" },
  { valor: "completado", etiqueta: "Fecha en que se terminó" },
];

const nombreDe = (p: Pedido) => (p.contacto ? nombreDeContacto({ nombre: p.contacto.nombre, telefono: p.contacto.telefono, correo: p.contacto.correo }, p.canal ?? undefined) : DATOS_BORRADOS);

function Situacion({ p }: { p: Pedido }) {
  const e = ESTADOS_PEDIDO[p.estado];
  const falta = p.estado === "EN_PROCESO" ? textoDeFalta(p) : null;
  const decidido = p.estado === "RECHAZADA" ? "Rechazado" : "Confirmado";
  return (
    <div className="flex min-w-[180px] flex-col gap-1 @max-[480px]:min-w-0 @max-[480px]:items-end">
      <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
      {falta ? <p className="text-xs text-ink">{falta}</p> : null}
      {p.motivo_rechazo ? <p className="text-xs text-ink">Motivo: {p.motivo_rechazo.texto}</p> : null}
      <p className="text-xs text-muted-foreground">
        {NOMBRE_ORIGEN[p.origen]} el {formatearFecha(p.recibido_en)}
      </p>
      {p.resuelto_en ? (
        <p className="text-xs text-muted-foreground">
          {decidido} el {formatearFecha(p.resuelto_en)}
          {p.resuelto_por ? ` por ${p.resuelto_por}` : ""}
        </p>
      ) : null}
      {p.completado_en ? <p className="text-xs text-muted-foreground">Terminado el {formatearFecha(p.completado_en)}</p> : null}
    </div>
  );
}

/** Los pedidos con búsqueda, filtros, orden y página en el servidor, y «Confirmar» o «Rechazar» en los que esperan. */
export function TablaBorrados({ filas, total, consulta }: { filas: Pedido[]; total: number; consulta: Consulta }) {
  const router = useRouter();
  const persona = usePersona();
  const lista = useListado({ ruta: "/borrados", consulta, total, config: CONFIG_BORRADOS });
  const confirmacion = useConfirmarFila<Pedido>(confirmarBorradoAction, "Confirmado.");
  const motivo = useRef("");
  const rechazo = useConfirmarFila<Pedido>((quien, id) => rechazarBorradoAction(quien, id, motivo.current), "Rechazado.");
  const [apertura, setApertura] = useState(0);
  const [alcance, setAlcance] = useState<{ id: string; alcance: Alcance | null } | null>(null);
  const disparador = useRef<HTMLElement | null>(null);
  const devolverFoco = (e: Event) => {
    if (e.defaultPrevented || !disparador.current?.isConnected) return;
    e.preventDefault();
    disparador.current.focus();
  };

  const elegir = (accion: string, p: Pedido, boton: HTMLElement | null) => {
    disparador.current = boton;
    if (accion === "ver") return router.push(`/bandeja?c=${p.conversacion_id}`);
    setApertura((n) => n + 1);
    if (accion === "rechazar") return rechazo.abrir(p);
    confirmacion.abrir(p);
    void verAlcanceAction(persona, p.id).then((r) => setAlcance({ id: p.id, alcance: r.alcance ?? null }));
  };

  const columnas: Columna<Pedido>[] = [
    {
      id: "persona",
      encabezado: "Persona",
      prioridad: 1,
      ocultable: false,
      celda: (p) => (
        <div className="flex min-w-[200px] flex-col gap-0.5 @max-[480px]:min-w-0">
          <span className="font-semibold text-ink">{nombreDe(p)}</span>
          {p.contacto ? <span className="text-xs break-words text-muted-foreground">{[p.contacto.telefono ?? p.contacto.correo, usuarioDeRed(p.contacto)].filter(Boolean).join(" · ")}</span> : null}
          <CodigoDePedido codigo={p.codigo} />
        </div>
      ),
    },
    { id: "estado", encabezado: "Estado y fechas", prioridad: 1, ocultable: false, celda: (p) => <Situacion p={p} /> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      fija: true,
      alinear: "derecha",
      celda: (p) => {
        const acciones = [
          ...(p.estado === "PENDIENTE" ? [{ id: "confirmar", etiqueta: "Confirmar y borrar", destructiva: true }, { id: "rechazar", etiqueta: "Rechazar" }] : []),
          ...(p.conversacion_id ? [{ id: "ver", etiqueta: "Ver la conversación" }] : []),
        ];
        return acciones.length ? <MenuAcciones etiqueta="Acciones" contexto={nombreDe(p)} acciones={acciones} alElegir={(id, boton) => elegir(id, p, boton)} /> : null;
      },
    },
  ];

  const filtro = (nombre: string) => consulta.filtros[nombre];
  const selector = (etiqueta: string, nombre: "estado" | "origen", opciones: { valor: string; etiqueta: string }[]) => (
    <Campo etiqueta={etiqueta}>
      <Select value={filtro(nombre) ?? TODOS} onValueChange={(v) => lista.ir({ filtros: { [nombre]: v === TODOS ? undefined : v } })}>
        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {opciones.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.etiqueta}</SelectItem>)}
        </SelectContent>
      </Select>
    </Campo>
  );
  const resultado = confirmacion.resultado ?? rechazo.resultado;
  const region = confirmacion.resultado ? confirmacion.region : rechazo.region;
  return (
    <div id="lista" className="flex scroll-mt-4 flex-col gap-3">
      {resultado ? (
        <div ref={region} role="status" tabIndex={-1} className={cn("rounded-xl px-3 py-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", CLASES_TONO.ok)}>
          {resultado}
        </div>
      ) : null}
      <DataTable
        etiqueta="Pedidos de borrado"
        columnas={columnas}
        datos={filas}
        getFilaId={(p) => p.id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={total}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Nombre, teléfono o código", "Buscar pedidos por nombre, teléfono, correo, usuario o código")}
            filtrosSinJs={[
              { nombre: "estado", etiqueta: "Estado", valor: filtro("estado"), opciones: ESTADOS },
              { nombre: "origen", etiqueta: "Origen", valor: filtro("origen"), opciones: ORIGENES },
            ]}
            filtros={
              <div className="flex flex-col gap-3">
                {selector("Estado", "estado", ESTADOS)}
                {selector("Origen", "origen", ORIGENES)}
                <Campo etiqueta="Ordenar por">
                  <Select value={consulta.orden} onValueChange={(v) => lista.ir({ orden: v, dir: consulta.dir })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ORDENES.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.etiqueta}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo etiqueta="Sentido">
                  <Select value={consulta.dir} onValueChange={(v) => lista.ir({ orden: consulta.orden, dir: v as "asc" | "desc" })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">De más nuevo a más viejo</SelectItem>
                      <SelectItem value="asc">De más viejo a más nuevo</SelectItem>
                    </SelectContent>
                  </Select>
                </Campo>
              </div>
            }
            filtrosActivos={Object.keys(consulta.filtros).length}
            onLimpiar={() => lista.ir({ filtros: { estado: undefined, origen: undefined } })}
            conteo={hayBusqueda(consulta) ? `${total} ${total === 1 ? "resultado" : "resultados"}` : `${total} ${total === 1 ? "pedido" : "pedidos"}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        vacio={
          total > 0 ? (
            <EmptyState icono={<Eraser className="size-5" aria-hidden />} titulo="Esta página está vacía." descripcion="Te pasaste del final de la lista." accion={{ etiqueta: "Ir a la primera página", onClick: () => lista.ir({ pagina: 1 }) }} />
          ) : hayBusqueda(consulta) ? (
            <EmptyState icono={<Eraser className="size-5" aria-hidden />} titulo="Ningún pedido coincide." descripcion="Probá con otro nombre, teléfono o código, o quitá los filtros." accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => router.push("/borrados") }} />
          ) : (
            <EmptyState icono={<Eraser className="size-5" aria-hidden />} titulo="Todavía no hay pedidos de borrado." descripcion="Aparecen cuando alguien escribe «borrar mis datos» en el chat, o cuando tu empresa borra los datos de una persona." />
          )
        }
      />
      {confirmacion.fila ? (
        <ConfirmarBorrado
          key={`confirmar-${apertura}`}
          abierto={confirmacion.abierto}
          nombre={nombreDe(confirmacion.fila)}
          alcance={alcance?.id === confirmacion.fila.id ? alcance.alcance : null}
          enviando={confirmacion.enviando}
          error={confirmacion.error}
          bloqueado={confirmacion.bloqueado}
          onConfirmar={confirmacion.confirmar}
          onCerrar={confirmacion.cerrar}
          alCerrarFoco={(e) => {
            confirmacion.alCerrarFoco(e);
            devolverFoco(e);
          }}
        />
      ) : null}
      {rechazo.fila ? (
        <RechazarPedido
          key={`rechazar-${apertura}`}
          abierto={rechazo.abierto}
          nombre={nombreDe(rechazo.fila)}
          enviando={rechazo.enviando}
          error={rechazo.error}
          bloqueado={rechazo.bloqueado}
          onRechazar={(m) => {
            motivo.current = m;
            rechazo.confirmar();
          }}
          onCerrar={rechazo.cerrar}
          alCerrarFoco={(e) => {
            rechazo.alCerrarFoco(e);
            devolverFoco(e);
          }}
        />
      ) : null}
    </div>
  );
}
