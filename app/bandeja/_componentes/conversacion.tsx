"use client";

import { ArrowLeft, MessageSquareOff } from "lucide-react";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import { Avatar, Button, EmptyState } from "@/components/ui";
import { IconoCanal } from "@/componentes/canal";
import { datosBorrados, nombreDeConversacion, usuarioDeRed } from "@/lib/contacto";
import { textoDeAccion } from "@/lib/bandeja/accion-sugerida";
import { escucharEnvios, itemDeEnvio, type Envio } from "@/lib/bandeja/envio";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { useConversacion, type ItemConFecha } from "@/lib/bandeja/hilo";
import type { Nombres } from "@/lib/bandeja/nombres";
import { usePlantillas } from "@/lib/bandeja/plantillas";
import { useSenalEscribiendo, useSenalViendo } from "@/lib/bandeja/presencia";
import { cambiarEntrada, cerradaPorLaApi, sePuedeSugerir, useEntrada, ventanaVigente } from "@/lib/bandeja/redactor";
import type { ConversacionViva } from "@/lib/bandeja/tiempo-real";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import { useBrief } from "@/lib/bandeja/useBrief";
import { AccionesConversacion, laAtendesVos, type IdAccion, type RefAcciones } from "./acciones";
import type { Contexto } from "./aplicacion";
import { FranjaBrief } from "./franja-brief";
import { estadoDe, type ParteDeLaPantalla } from "./caida";
import { Hilo } from "./hilo";
import { usePasarDeEtapa } from "./pasar-de-etapa";
import { PresenciaEnHilo } from "./presencia";
import { Redactor, type RefRedactor } from "./redactor";
import { SinEnviar } from "./sin-enviar";

const sinPermisos = (d: DetalleConversacion): DetalleConversacion => ({
  ...d,
  permisos: { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: false, puede_resolver: false, puede_reabrir: false, puede_escribir: false },
});

/** Lo que piden los atajos y el tiempo real de la conversación abierta. */
export type RefConversacion = RefRedactor & ConversacionViva & { accion(accion: IdAccion): void; refrescar(): void; /** Lo que se sugiere, donde la persona lo revisa. Sin nada para hacer, nada. */ hacer(): void };

type Props = {
  id: string;
  /** El nombre que ya mostraba la lista, mientras llega el detalle. */
  nombre?: string;
  contexto: Contexto;
  nombres: Nombres;
  /** Algo salió o cambió: la lista y los contadores quedaron viejos. */
  onCambio(): void;
  onLeida(id: string): void;
  onNoDisponible(id: string): void;
  /** La bandeja dejó de estar habilitada o cambió de modo. */
  onModo(): void;
  onVolver(): void;
  /** Abre los datos del cliente, donde no están fijos al costado. */
  onCliente?(): void;
  /** Abrir otra (al reabrir puede haber ya una abierta). */
  onIr(id: string): void;
  /** Lo que se sabe de la abierta, para lo que se dibuja al costado. */
  onDetalle?(detalle: DetalleConversacion | null): void;
  /** Cómo va la lectura del hilo. */
  onEstado?(id: string, estado: ParteDeLaPantalla["estado"]): void;
  /** Se resolvió con éxito y esta sigue siendo la abierta. */
  onResuelta?(id: string, nombre: string): void;
  ref?: Ref<RefConversacion>;
};

function quienAtiende(d: DetalleConversacion, yo: string) {
  if (d.estado === "CERRADA") return "Cerrada";
  if (d.estado === "BOT") return "La atiende el bot";
  if (!d.asignado) return "Sin asignar";
  return laAtendesVos(d, yo) ? "La atendés vos" : `La atiende ${d.asignado.nombre}`;
}

function etiquetaDe({ fase, contenido }: Envio): string {
  const nota = contenido.clase === "nota";
  if (fase === "confirmar") return "Falta confirmar";
  if (fase === "incierto") return nota ? "No sabemos si se guardó" : "No sabemos si salió";
  if (fase === "fallo") return nota ? "No se guardó" : "No salió";
  return nota ? "Guardando" : "Enviando";
}

/** Si ya volvió fallado, sin la relectura no se sabe si le llegó al cliente: se toma como incierto. */
const conDuda = <T extends ItemConFecha>(i: T): T => (i.clase === "mensaje" && i.estado === "FALLIDO" && i.envio_incierto === undefined ? { ...i, envio_incierto: true } : i);

/** Lo que admite la API como indicación para una sugerencia. */
const INDICACION_MAXIMA = 300;
/** Sin dejar un emoji cortado por la mitad al final. */
const comoIndicacion = (accion: string) => accion.slice(0, INDICACION_MAXIMA).replace(/[\uD800-\uDBFF]$/, "").trim();

/** Una conversación abierta. Se monta con `key={id}`: nada de una (posición, avisos, pedidos en vuelo) pasa a otra. */
export function Conversacion({ id, nombre, contexto, nombres, onCambio, onLeida, onNoDisponible, onModo, onVolver, onCliente, onIr, onDetalle, onEstado, onResuelta, ref }: Props) {
  const { yo } = contexto;
  const conversacion = useConversacion(id);
  const { detalle, noDisponible, codigo, agregar, refrescar, ponerAlDia, ocultar } = conversacion;
  const [vistoHasta, setVistoHasta] = useState<string | null>(null);
  const redactor = useRef<RefRedactor>(null);
  const acciones = useRef<RefAcciones>(null);
  const encabezado = useRef<HTMLHeadingElement>(null);
  const alHacer = useRef<() => void>(() => undefined);
  useImperativeHandle(
    ref,
    () => ({ ponerAlDia, ocultar, refrescar, hacer: () => alHacer.current(), enfocar: (modo) => redactor.current?.enfocar(modo), insertar: (texto) => redactor.current?.insertar(texto), rapidas: () => redactor.current?.rapidas(), sugerir: (indicacion) => redactor.current?.sugerir(indicacion), accion: (accion) => acciones.current?.elegir(accion) }),
    [ponerAlDia, ocultar, refrescar],
  );

  const capacidades = detalle?.canal.capacidades;
  const plantillas = usePlantillas(id, !contexto.soloLectura && Boolean(capacidades?.ventana_24h || capacidades?.plantillas), detalle?.ultimo_entrante_id ?? null);

  const llave = `${yo}:${id}`;
  const entrada = useEntrada(llave);
  const { envio, falloEnHilo } = entrada;
  const ventana = detalle && ventanaVigente(plantillas.ventana, detalle.ventana);
  // De una persona borrada no queda a quién escribirle ni qué hacer con la conversación.
  const borrada = Boolean(detalle && datosBorrados(detalle));
  const puedeEscribir = Boolean(detalle?.permisos.puede_escribir) && !contexto.soloLectura && !borrada;
  const { brief, preparando, actualizar } = useBrief({ detalle, activo: puedeEscribir, refrescar });
  const puedeUsar = puedeEscribir && sePuedeSugerir({ ...detalle!, brief }, ventana!) && !cerradaPorLaApi(entrada, detalle!.ultimo_entrante_id);
  useSenalViendo(id, Boolean(detalle) && !contexto.soloLectura && !borrada);
  useSenalEscribiendo(id, llave, Boolean(detalle?.permisos.puede_responder && detalle.permisos.puede_escribir) && !contexto.soloLectura && !borrada);
  const pendiente = useMemo(() => {
    // De uno anterior a recargar la página no queda el texto: lo cuenta el redactor.
    if (!envio || envio.recuperado) return null;
    const estado = envio.fase === "fallo" ? "FALLIDO" : "ENCOLADO";
    return { clave: envio.clave, item: itemDeEnvio(envio, { id: envio.clave, estado, fecha: envio.fecha }), etiqueta: etiquetaDe(envio) };
  }, [envio]);
  // Ya está a la vista, en el hilo y con su motivo.
  const visto = Boolean(falloEnHilo && detalle);
  useEffect(() => {
    if (visto) cambiarEntrada(llave, { falloEnHilo: null });
  }, [visto, llave]);
  useEffect(() => {
    // Sin acceso no hay hilo donde mostrarlo: que quede anotado, como cuando no se está mirando.
    if (noDisponible) return;
    return escucharEnvios(llave, (s) => {
      // De los reintentos se ocupa el hilo.
      if (s.tipo === "reintento") return;
      // Se dibuja ya: el que decía «Enviando» se saca en el mismo cuadro.
      if (s.tipo === "listo") flushSync(() => agregar(conDuda(s.item)));
      // Lo que rechazó la API suele decir que algo cambió (quién la atiende, si está abierta): se relee. Sin red o sin sesión, no.
      const { status } = s.tipo === "fallo" && s.error instanceof ErrorBandeja ? s.error : { status: null };
      if (status !== 401 && status !== 0) refrescar();
    });
  }, [llave, noDisponible, agregar, refrescar]);

  const titulo = detalle ? nombreDeConversacion(detalle) : (nombre ?? "Conversación");
  const etapa = usePasarDeEtapa({
    id,
    nombre: titulo,
    onCambio: () => {
      refrescar();
      onCambio();
    },
  });
  // Una API anterior no dice cómo hacerla: ahí se ofrece responder, como siempre.
  const accion = !brief || !puedeEscribir ? null : brief.accion === undefined ? ({ tipo: "RESPONDER" } as const) : brief.accion;
  const preparar = (texto: string) => redactor.current?.sugerir(comoIndicacion(texto));
  function hacer() {
    if (accion?.tipo === "ETAPA") etapa.pasar(accion);
    else if (accion?.tipo === "RECORDAR") acciones.current?.recordar(accion.hasta);
    else if (accion && brief?.proxima_accion) preparar(brief.proxima_accion);
  }
  useLayoutEffect(() => {
    alHacer.current = hacer;
  });

  const avisos = useRef({ onNoDisponible, onModo });
  useEffect(() => {
    avisos.current = { onNoDisponible, onModo };
  });
  useEffect(() => onDetalle?.(detalle), [detalle, onDetalle]);
  const lectura = estadoDe(conversacion.caida, conversacion.fase === "cargando");
  useEffect(() => onEstado?.(id, lectura), [id, lectura, onEstado]);
  useEffect(() => {
    if (noDisponible) avisos.current.onNoDisponible(id);
  }, [noDisponible, id]);
  useEffect(() => {
    if (codigo === "BANDEJA_SOLO_ADMIN" || codigo === "BANDEJA_EN_MODO_CHATWOOT") avisos.current.onModo();
  }, [codigo]);

  if (noDisponible) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div role="alert" className="my-auto">
          <EmptyState
            icono={<MessageSquareOff aria-hidden className="size-5" />}
            titulo="Ya no tenés acceso a esta conversación"
            descripcion="Puede que la hayan asignado a otra persona."
            accion={{ etiqueta: "Volver a la lista", onClick: onVolver }}
          />
        </div>
        <SinEnviar llave={llave} sinAcceso />
      </div>
    );
  }

  const usuario = detalle && usuarioDeRed(detalle.contacto);
  return (
    <div data-conversacion={id} className="@container flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line bg-surface py-2 pr-3 pl-1.5 @3xl/marco:px-4">
        <Button type="button" variant="ghost" size="icon" aria-label="Volver a la lista" className="-mr-2 @3xl/marco:hidden" onClick={onVolver}>
          <ArrowLeft aria-hidden />
        </Button>
        <span className="hidden @3xl/marco:contents">
          <Avatar nombre={detalle ? detalle.contacto.nombre : (nombre ?? null)} tamano="sm" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 ref={encabezado} tabIndex={-1} className="truncate text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
            {titulo}
          </h2>
          <p className="flex text-xs text-muted-foreground">
            {detalle ? (
              <>
                {/* El ícono va primero y no se achica: por dónde escribe se ve hasta en el teléfono. */}
                <IconoCanal tipo={detalle.canal.tipo} className="mr-1 size-3.5 shrink-0 self-center" />
                {usuario && <span className="min-w-8 shrink-[99] truncate">{usuario}</span>}
                <span className="min-w-0 truncate">
                  {usuario && <span className="whitespace-pre"> · </span>}
                  {quienAtiende(detalle, yo)} · por {detalle.canal.nombre}
                </span>
              </>
            ) : conversacion.fase === "error" ? (
              "No se pudo cargar"
            ) : (
              "Cargando…"
            )}
          </p>
        </div>
        {detalle && (
          <AccionesConversacion
            ref={acciones}
            detalle={borrada ? sinPermisos(detalle) : detalle}
            yo={yo}
            soloLectura={contexto.soloLectura}
            onCambio={() => {
              refrescar();
              onCambio();
            }}
            onIr={onIr}
            onCliente={onCliente}
            onResuelta={onResuelta && (() => onResuelta(id, titulo))}
            alPerderFoco={() => encabezado.current?.focus()}
          />
        )}
      </div>
      <FranjaBrief brief={brief} preparando={preparando} onActualizar={puedeEscribir ? actualizar : undefined} onUsar={puedeUsar && accion?.tipo === "RESPONDER" ? preparar : undefined} hacer={accion && accion.tipo !== "RESPONDER" ? { texto: textoDeAccion(accion), ocupado: etapa.ocupado, onHacer: hacer } : undefined} />
      {etapa.aviso}
      <Hilo conversacion={conversacion} yo={yo} nombres={nombres} pendiente={pendiente} onVisto={(f) => setVistoHasta((v) => (v && Date.parse(v) >= Date.parse(f) ? v : f))} onLeida={() => onLeida(id)} onCambio={onCambio} borrada={borrada} administra={contexto.rol === "ADMIN"} />
      {!contexto.soloLectura && !borrada && <PresenciaEnHilo id={id} />}
      {borrada && <p className="shrink-0 border-t border-line bg-muted px-4 py-3 text-sm text-muted-foreground">Se borraron los datos de esta persona: no se puede escribir.</p>}
      {detalle && !contexto.soloLectura && !borrada && <Redactor key={llave} llave={llave} yo={yo} administra={contexto.rol === "ADMIN"} detalle={detalle} ventana={ventana!} plantillas={plantillas} vistoHasta={vistoHasta} onEnviado={onCambio} ref={redactor} />}
      {(contexto.soloLectura || (!detalle && conversacion.fase === "error")) && <SinEnviar llave={llave} />}
    </div>
  );
}
