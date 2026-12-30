"use client";

import { ArrowDown, MessagesSquare, RotateCw } from "lucide-react";
import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, cn, DialogoConfirmar, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { nombreDeContacto } from "@/lib/contacto";
import { pedir } from "@/lib/bandeja/cliente";
import { escucharEnvios } from "@/lib/bandeja/envio";
import { idsDeEventos } from "@/lib/bandeja/frases";
import { focoLibre } from "@/lib/bandeja/gestos";
import { claveDeItem, primerNoLeido, tieneFecha, type Conversacion } from "@/lib/bandeja/hilo";
import type { Nombres } from "@/lib/bandeja/nombres";
import { notaLegible } from "@/lib/bandeja/nota-derivacion";
import { useEntrada } from "@/lib/bandeja/redactor";
import { reintentarMensaje, type Reintento } from "@/lib/bandeja/reintentos";
import type { EventoHilo, ItemHilo, MensajeHilo, NotaHilo } from "@/lib/bandeja/tipos";
import { formatearFecha } from "@/lib/formato";
import { esperaRespuesta } from "./acciones";
import { AvisoSesion } from "./aviso-sesion";
import { EnCaida } from "./caida";
import { Mensaje } from "./mensaje";
import { useVolverFoco } from "./volver-foco";

/** A esta distancia del final se considera que se está leyendo lo último. */
const CERCA_DEL_FINAL = 48;
/** Lo que se deja a la vista por encima del primer mensaje sin leer. */
const AIRE = 64;
/** Alrededor de la última pregunta del cliente. */
const MARGEN = 16;
/** Si no se pudo marcar como leída, cuánto se espera para volver a probar. */
const ESPERA_LEIDA_MS = 15_000;

/** Lo que se está mandando y todavía no está en el hilo. */
export type Pendiente = { clave: string; item: MensajeHilo | NotaHilo; /** Cómo va: «Enviando», «No sabemos si salió». */ etiqueta?: string };

type Props = {
  conversacion: Conversacion;
  yo: string;
  nombres: Nombres;
  pendiente?: Pendiente | null;
  /** Hasta dónde vio esta persona: la fecha del ítem más nuevo que estuvo a la vista. */
  onVisto(fecha: string): void;
  onLeida(): void;
  /** Salió un mensaje nuevo (un reintento): la lista y los contadores pueden cambiar. */
  onCambio(): void;
  /** Se borraron los datos de la persona: nada de lo vacío «lo borró ella», y no hay qué reintentar. */
  borrada?: boolean;
  /** Es ADMIN: en «¿Por qué recomendó esto?» se le ofrece cambiar la guía. */
  administra?: boolean;
};

const visible = () => document.visibilityState === "visible";
const nodoDe = (caja: HTMLElement, clave: string) => caja.querySelector<HTMLElement>(`[data-item="${CSS.escape(clave)}"]`);

function dia(iso: string, ahora: number) {
  const fecha = formatearFecha(iso);
  if (fecha === formatearFecha(new Date(ahora).toISOString())) return "Hoy";
  if (fecha === formatearFecha(new Date(ahora - 86_400_000).toISOString())) return "Ayer";
  return fecha;
}

const Separador = ({ children, nuevos }: { children: ReactNode; nuevos?: boolean }) => (
  <div className={cn("flex items-center gap-3 py-1 text-[11px] font-semibold", nuevos ? "text-primary" : "text-muted-foreground")}>
    <span aria-hidden className={cn("h-px flex-1", nuevos ? "bg-primary/40" : "bg-line")} />
    {children}
    <span aria-hidden className={cn("h-px flex-1", nuevos ? "bg-primary/40" : "bg-line")} />
  </div>
);

function Cargando() {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando…" className="flex flex-1 flex-col justify-end gap-3 p-4">
      {["w-3/5", "w-2/5 self-end", "w-1/2", "w-3/5 self-end"].map((c, i) => (
        <Skeleton key={i} className={cn("h-14 rounded-2xl", c)} />
      ))}
    </div>
  );
}

const SIN_REINTENTOS: Record<string, Reintento> = {};

/** «Reintentar» de los mensajes fallidos: el que lo reemplaza entra al hilo y, si se lo pidió recién, se va a él. */
function useReintentos({ conversacion: { detalle, items, agregar, refrescar }, yo, alLlegar, onCambio }: { conversacion: Conversacion; yo: string; alLlegar(clave: string): void; onCambio(): void }) {
  const id = detalle?.id;
  const llave = `${yo}:${id ?? ""}`;
  const { reintentos = SIN_REINTENTOS } = useEntrada(llave);
  const nombre = detalle ? nombreDeContacto({ nombre: detalle.contacto.nombre, telefono: detalle.contacto.telefono_e164 }, detalle.canal?.tipo) : null;
  const actual = useRef({ items, alLlegar });
  useEffect(() => {
    actual.current = { items, alLlegar };
  });
  useEffect(() => {
    if (!id) return;
    return escucharEnvios(llave, (s) => {
      if (s.tipo !== "reintento") return;
      // Lo que hay en la API puede haber cambiado (también quién la atiende). Después de agregar: lo que diga la relectura gana.
      if (!s.mensaje) return refrescar();
      const { items: ahora, alLlegar: llegar } = actual.current;
      const { id: nuevo, estado, fecha, autor_usuario_id, envio_incierto } = s.mensaje;
      const mensajes = ahora.filter((i) => i.clase === "mensaje");
      const original = mensajes.find((i) => i.id === s.de);
      if (original && !mensajes.some((i) => i.id === nuevo)) agregar({ ...original, id: nuevo, estado, fecha, error_legible: null, envio_incierto: estado === "FALLIDO" ? envio_incierto !== false : undefined, autor: { tipo: "persona", usuario_id: autor_usuario_id ?? yo } });
      refrescar();
      if (s.recien) llegar(`mensaje:${nuevo}`);
    });
  }, [id, llave, yo, agregar, refrescar]);

  const reintentar = useCallback((m: MensajeHilo) => void (id && reintentarMensaje({ llave, conversacionId: id, nombre, yo, mensajeId: m.id, onEnviado: onCambio })), [id, llave, nombre, yo, onCambio]);
  return { reintentos, reintentar };
}

/** El historial: de viejo a nuevo, sin mover nunca lo que se está leyendo. */
export function Hilo({ conversacion, yo, nombres, pendiente, onVisto, onLeida, onCambio, borrada, administra }: Props) {
  const { detalle, items, fase, error, sesionVencida, siguiente, leidoHasta, cargarAnteriores, refrescar, releer } = conversacion;
  const enCaida = useContext(EnCaida) && Boolean(conversacion.caida);
  const id = detalle?.id;
  const caja = useRef<HTMLDivElement>(null);
  const contenido = useRef<HTMLDivElement>(null);
  /** Se está leyendo el final: lo nuevo se sigue. */
  const pegado = useRef(true);
  const colocado = useRef(false);
  /** El primer ítem a la vista y a qué altura: si algo cambia más arriba, se lo deja donde estaba. */
  const ancla = useRef<{ clave: string; alto: number; /** Dónde empezaba el hilo en la pantalla. */ borde: number } | null>(null);
  const destino = useRef<string | null>(null);
  const [lejos, setLejos] = useState(false);
  const [hayNuevos, setHayNuevos] = useState(false);
  const [ahora] = useState(() => Date.now());

  const version = useSyncExternalStore(nombres.suscribir, nombres.version, nombres.version);
  useEffect(() => {
    void nombres.asegurar(idsDeEventos(items.filter((i): i is EventoHilo => i.clase === "evento")));
  }, [items, nombres]);

  const { reintentos, reintentar } = useReintentos({
    conversacion,
    yo,
    onCambio,
    alLlegar: (clave) => {
      destino.current = clave;
      if (caja.current && nodoDe(caja.current, clave)) irAlDestino();
    },
  });

  // La marca «Nuevos» es de lo que había al abrir: lo que llega mientras se lee no la mueve.
  const ultimo = items.findLast(tieneFecha);
  const [corte, setCorte] = useState<string | null>(null);
  if (corte === null && ultimo) setCorte(ultimo.fecha);
  const nuevosDesde = useMemo(
    () =>
      corte
        ? primerNoLeido(
            items.filter((i) => tieneFecha(i) && i.conversacion_id === id && Date.parse(i.fecha) <= Date.parse(corte)),
            leidoHasta,
          )
        : null,
    [items, corte, id, leidoHasta],
  );

  // Al abrir con algo sin contestar, la última pregunta del cliente queda a la vista, aunque después lleguen el resumen o la
  // sugerencia y achiquen el hilo; hasta que la persona lo mueva.
  const pregunta = useRef<string | null>(null);
  const siguePregunta = useRef(true);
  const inicio = useRef<string | null>(null);
  useLayoutEffect(() => {
    const pendiente = detalle && (detalle.entrante_pendiente_id === undefined ? (esperaRespuesta(detalle) ? detalle.ultimo_entrante_id : null) : detalle.entrante_pendiente_id);
    pregunta.current = pendiente ? `mensaje:${pendiente}` : null;
  });
  const nodoDeLaPregunta = () => (siguePregunta.current && pregunta.current && caja.current ? nodoDe(caja.current, pregunta.current) : null);
  const moverAMano = () => {
    siguePregunta.current = false;
  };
  const colocar = useCallback(() => {
    const c = caja.current!;
    const nuevos = inicio.current ? nodoDe(c, inicio.current) : null;
    let alto = nuevos ? Math.max(0, nuevos.offsetTop - AIRE) : c.scrollHeight;
    const p = nodoDeLaPregunta();
    if (p) alto = Math.max(0, Math.min(Math.max(alto, p.offsetTop + p.offsetHeight + MARGEN - c.clientHeight), p.offsetTop - MARGEN));
    c.scrollTop = alto;
  }, []);

  const leida = useRef<{ hasta: number; noAntesDe: number }>({ hasta: -Infinity, noAntesDe: 0 });
  const avisos = useRef({ onVisto, onLeida });
  useEffect(() => {
    avisos.current = { onVisto, onLeida };
  });

  /** Mira qué quedó a la vista: de ahí salen el ancla, «Mensajes nuevos», hasta dónde se vio y la marca de leída. */
  const revisar = useCallback(() => {
    const c = caja.current;
    if (!c || !colocado.current) return;
    const nodos = [...c.querySelectorAll<HTMLElement>("[data-item]")];
    pegado.current = c.scrollHeight - c.scrollTop - c.clientHeight <= CERCA_DEL_FINAL;
    const primero = nodos.find((n) => n.offsetTop + n.offsetHeight > c.scrollTop);
    ancla.current = primero ? { clave: primero.dataset.item!, alto: primero.offsetTop - c.scrollTop, borde: c.getBoundingClientRect().top } : null;
    setLejos(!pegado.current);
    if (pegado.current) setHayNuevos(false);

    if (!visible()) return;
    const conFecha = nodos.filter((n) => n.dataset.fecha);
    const visto = pegado.current ? conFecha.at(-1) : conFecha.findLast((n) => n.offsetTop < c.scrollTop + c.clientHeight - AIRE / 2);
    if (visto) avisos.current.onVisto(visto.dataset.fecha!);

    // Lo que salió después de la pregunta no la deja sin leer.
    const p = nodoDeLaPregunta();
    const preguntaVista = p && p.offsetTop + p.offsetHeight <= c.scrollTop + c.clientHeight ? p.dataset.fecha : undefined;
    const hasta = pegado.current ? conFecha.at(-1)?.dataset.fecha : preguntaVista;
    const l = leida.current;
    if (!hasta || !id || Date.parse(hasta) <= Math.max(l.hasta, leidoHasta ? Date.parse(leidoHasta) : -Infinity) || Date.now() < l.noAntesDe) return;
    const previa = l.hasta;
    l.hasta = Date.parse(hasta);
    pedir(`conversaciones/${id}/leida`, { metodo: "POST", cuerpo: { hasta } }).then(
      () => avisos.current.onLeida(),
      () => {
        l.hasta = previa;
        l.noAntesDe = Date.now() + ESPERA_LEIDA_MS;
      },
    );
  }, [id, leidoHasta]);

  /** Después de cada cambio de contenido o de tamaño: al final si se leía el final; si no, lo que se leía queda donde estaba. */
  const acomodar = useCallback(() => {
    const c = caja.current;
    if (!c || !colocado.current) return;
    const nodo = ancla.current && nodoDe(c, ancla.current.clave);
    if (nodoDeLaPregunta()) colocar();
    else if (pegado.current) c.scrollTop = c.scrollHeight;
    // Si lo que hay encima del hilo creció (la franja), tapa un poco más: lo que se leía no baja.
    else if (nodo) c.scrollTop = nodo.offsetTop - ancla.current!.alto + c.getBoundingClientRect().top - ancla.current!.borde;
    revisar();
  }, [revisar, colocar]);

  const bajar = useCallback(() => {
    siguePregunta.current = false;
    pegado.current = true;
    acomodar();
  }, [acomodar]);

  /** Lleva al mensaje que reemplazó a uno reintentado. */
  function irAlDestino() {
    const nodo = caja.current && destino.current ? nodoDe(caja.current, destino.current) : null;
    if (!nodo) return;
    destino.current = null;
    siguePregunta.current = false;
    nodo.scrollIntoView({ block: "center" });
    // Si ya está escribiendo en otro lado, el foco se queda ahí.
    if (focoLibre(caja.current)) nodo.focus({ preventScroll: true });
    revisar();
  }

  const claveUltimo = ultimo ? claveDeItem(ultimo) : null;
  const previo = useRef<string | null>(null);
  useLayoutEffect(() => {
    const c = caja.current;
    if (!c || !items.length) return;
    if (!colocado.current) {
      colocado.current = true;
      inicio.current = nuevosDesde;
      colocar();
      revisar();
    } else {
      if (previo.current !== claveUltimo && !pegado.current && !destino.current) setHayNuevos(true);
      acomodar();
      irAlDestino();
    }
    previo.current = claveUltimo;
    // Solo cuando cambia el contenido: `acomodar` y `revisar` cambian con el `id`, y con él se monta otro hilo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // Lo que mando yo se ve siempre, aunque estuviera leyendo más arriba.
  const clavePendiente = pendiente?.clave;
  useLayoutEffect(() => {
    if (clavePendiente) bajar();
  }, [clavePendiente, bajar]);

  // El redactor que crece, el teclado del teléfono o una letra que termina de cargar cambian el alto sin cambiar los ítems.
  useEffect(() => {
    const observador = new ResizeObserver(acomodar);
    if (caja.current) observador.observe(caja.current);
    if (contenido.current) observador.observe(contenido.current);
    document.addEventListener("visibilitychange", revisar);
    return () => {
      observador.disconnect();
      document.removeEventListener("visibilitychange", revisar);
    };
  }, [acomodar, revisar]);

  const reintentoDe = (i: ItemHilo) => {
    if (borrada || i.clase !== "mensaje" || i.direccion !== "SALIENTE" || i.estado !== "FALLIDO") return undefined;
    const propio = i.conversacion_id === id && i.autor.tipo === "persona" && Boolean(i.autor.usuario_id);
    const r = reintentos[i.id];
    const hecho = r?.fase === "hecho";
    return {
      ofrecer: propio && !hecho && !r?.cerrado && (r?.fase !== "incierto" || Boolean(r.repetible)) && detalle!.permisos.puede_responder,
      corriendo: r?.fase === "enviando",
      aviso: r?.texto,
      hecho,
    };
  };

  // Un reintento de algo que quizá llegó se confirma antes. Si mientras tanto se aclara, la pregunta se cierra sola.
  const [porConfirmar, setPorConfirmar] = useState<string | null>(null);
  const dudoso = items.find((i): i is MensajeHilo => i.clase === "mensaje" && i.id === porConfirmar && i.envio_incierto === true);
  const foco = useVolverFoco(() => caja.current?.focus());
  const anotarFoco = useRef(foco.anotar);
  useEffect(() => {
    anotarFoco.current = foco.anotar;
  });
  const alReintentar = useCallback(
    (m: MensajeHilo) => {
      if (m.envio_incierto !== true) return reintentar(m);
      anotarFoco.current(document.activeElement as HTMLElement | null);
      setPorConfirmar(m.id);
    },
    [reintentar],
  );

  function cuerpo() {
    if (fase === "cargando") return <Cargando />;
    if (fase === "error") return sesionVencida ? null : enCaida ? <Cargando /> : <ErrorState error={error} descripcion="No pudimos traer los mensajes." onReintentar={refrescar} className="my-auto" />;
    if (!items.length && !pendiente) {
      return <EmptyState icono={<MessagesSquare aria-hidden className="size-5" />} titulo="Todavía no hay mensajes" descripcion="Cuando haya, los vas a ver acá." className="my-auto" />;
    }
    let anterior: string | null = null;
    return (
      <>
        {siguiente && (
          <Button type="button" variant="outline" size="sm" className="self-center" disabled={fase === "cargandoMas"} onClick={cargarAnteriores}>
            {fase === "cargandoMas" ? "Cargando…" : "Cargar anteriores"}
          </Button>
        )}
        {items.map((i) => {
          // La del bot que solo repite el motivo: ya lo dice el evento.
          if (i.clase === "nota" && i.autor.tipo === "sistema" && !notaLegible(i.texto)) return null;
          const clave = claveDeItem(i);
          const d = tieneFecha(i) ? dia(i.fecha, ahora) : anterior;
          const cambiaDia = d !== anterior;
          anterior = d;
          return (
            <Fragment key={clave}>
              {cambiaDia && <Separador>{d}</Separador>}
              {clave === nuevosDesde && <Separador nuevos>Nuevos</Separador>}
              <div data-item={clave} data-fecha={tieneFecha(i) ? i.fecha : undefined} tabIndex={-1} className="flex flex-col gap-1 rounded-2xl outline-none focus:ring-2 focus:ring-primary/40">
                <Mensaje item={i} borrada={borrada} administra={administra} yo={yo} nombres={nombres} version={version} reintento={reintentoDe(i)} onReintentar={alReintentar} onVencido={releer} />
              </div>
            </Fragment>
          );
        })}
        {pendiente && (
          <div className="flex flex-col gap-1">
            <Mensaje item={pendiente.item} yo={yo} nombres={nombres} version={version} local={pendiente.etiqueta ?? "Enviando"} onReintentar={alReintentar} onVencido={releer} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {sesionVencida && <AvisoSesion onReintentar={refrescar} />}
      {error && !sesionVencida && !enCaida && fase !== "error" && (
        <div role="alert" className="flex shrink-0 items-center justify-between gap-2 bg-warn-soft px-3 py-1.5 text-sm text-warn-ink">
          {error}
          <Button type="button" variant="ghost" size="sm" onClick={refrescar}>
            <RotateCw aria-hidden />
            Actualizar
          </Button>
        </div>
      )}
      {/* `overflow-anchor: none`: del lugar se ocupa `acomodar`; con los dos, el navegador lo corregiría dos veces. */}
      <div ref={caja} role="log" aria-label="Mensajes" aria-busy={fase === "cargandoMas"} tabIndex={0} onScroll={revisar} onWheel={moverAMano} onTouchMove={moverAMano} onPointerDown={moverAMano} onKeyDown={moverAMano} className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain outline-none [overflow-anchor:none] focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset">
        <div ref={contenido} className="flex min-h-full shrink-0 flex-col justify-end gap-2.5 p-4">
          {cuerpo()}
        </div>
      </div>
      {lejos && (
        <Button
          type="button"
          size={hayNuevos ? "sm" : "icon-sm"}
          variant={hayNuevos ? "default" : "outline"}
          aria-label={hayNuevos ? undefined : "Ir al final"}
          className="absolute right-4 bottom-3 rounded-full shadow-md"
          onClick={bajar}
        >
          <ArrowDown aria-hidden />
          {hayNuevos && "Mensajes nuevos"}
        </Button>
      )}
      <DialogoConfirmar
        abierto={Boolean(dudoso && reintentoDe(dudoso)?.ofrecer)}
        titulo="Puede llegarle dos veces"
        mensaje="No sabemos si este mensaje le llegó al cliente. Si lo mandás de nuevo, puede recibirlo dos veces."
        textoConfirmar="Enviar de nuevo"
        alCerrarFoco={foco.alCerrar}
        onConfirmar={() => {
          setPorConfirmar(null);
          // El segundo clic llega mientras el diálogo se cierra.
          if (dudoso) reintentar(dudoso);
        }}
        onCerrar={() => setPorConfirmar(null)}
      />
    </div>
  );
}
