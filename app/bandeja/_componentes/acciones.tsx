"use client";

import { Bot, CircleCheck, Clock, Hand, RotateCcw, Tag, UserRound, UserRoundPlus, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import { Button, Checkbox, cn, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label, MenuAcciones, Nota, Skeleton } from "@/components/ui";
import { cambiarPreferencia, usePreferencias } from "@/lib/bandeja/avisos";
import { pedir, type OpcionesPedido } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { desdeAca } from "@/lib/bandeja/gestos";
import { olvidarConLaPersona } from "@/lib/bandeja/persona";
import type { DetalleConversacion, Paginado, ResultadoCierre } from "@/lib/bandeja/tipos";
import { formatearFecha, formatearHora } from "@/lib/formato";
import { AvisoSesion } from "./aviso-sesion";
import { useVolverFoco } from "./volver-foco";
import { SelectorEquipo, SelectorEtiquetas, SelectorPersona, SelectorResultado, useLectura, type Opcion } from "./selectores";

export type IdAccion = "tomar" | "asignar" | "posponer" | "devolver" | "etiquetar" | "resolver" | "reabrir";
/** Lo mismo que tocar su botón; sin el permiso no hace nada. */
export type RefAcciones = { elegir(accion: IdAccion): void; /** El diálogo de posponer con esa fecha ya puesta. */ recordar(hasta: string): void };

type Props = {
  detalle: DetalleConversacion;
  yo: string;
  soloLectura: boolean;
  /** Algo cambió (o pudo cambiar): hay que releer la conversación, la lista y los contadores. */
  onCambio(): void;
  onIr(id: string): void;
  /** El control que abrió un diálogo ya no está: el foco va al encabezado de la conversación. */
  alPerderFoco(): void;
  /** Abre los datos del cliente. Con el panel fijo al costado (80rem) no se ofrece en ancho. */
  onCliente?(): void;
  /** Se resolvió con éxito. */
  onResuelta?(): void;
  ref?: Ref<RefAcciones>;
};

/** Lo que la persona tenía a la vista cuando decidió. */
type Visto = { asignado: string | null; ultimo: string | null };
type Dialogo = { tipo: "asignar" | "posponer" | "devolver" | "resolver" | "etiquetar"; visto: Visto; /** Al posponer, la fecha que se sugiere. */ sugerida?: string };
type CambioEtiquetas = { quitar: Opcion[]; agregar: Opcion[] };
type Peticion = { ruta: string; metodo?: OpcionesPedido["metodo"]; cuerpo?: unknown } | { etiquetas: CambioEtiquetas };
type Aviso = { texto: string; sesion?: boolean; reintentar?: Peticion; tomar?: boolean; resultado?: boolean; /** La conversación a la que se ofrece ir. */ ir?: string };

const vistoDe = (d: DetalleConversacion): Visto => ({ asignado: d.asignado?.usuario_id ?? null, ultimo: d.ultimo_entrante_id });

/** Con esto se decide lo que dice el encabezado y también si se ofrece «Tomar»: no se pueden contradecir. */
export const laAtendesVos = (d: DetalleConversacion, yo: string) => d.estado !== "BOT" && d.estado !== "CERRADA" && d.asignado?.usuario_id === yo;

/** El cliente espera que le conteste una persona: lo del bot no cuenta. Es la regla de la API; una anterior no la manda, y se mira quién habló último. */
export const esperaRespuesta = (d: DetalleConversacion): boolean =>
  d.entrante_pendiente_id === undefined ? d.ultimo_mensaje?.direccion !== "SALIENTE" : d.entrante_pendiente_id !== null;

const enLista = (etiquetas: { nombre: string }[]) => etiquetas.map((e) => e.nombre).join(", ");

/**
 * Manda solo lo que cambió la persona (quitar y después agregar), así no pisa lo que otra sumó o quitó. La acción de varias
 * responde 200 aunque la fila falle: hay que mirar `ok`.
 */
async function cambiarEtiquetas(id: string, { quitar, agregar }: CambioEtiquetas): Promise<void> {
  const mandar = async (etiquetas: Opcion[], modo_etiquetas: "quitar" | "agregar") => {
    if (!etiquetas.length) return;
    const { resultados } = await pedir<{ resultados: { ok: boolean; codigo?: string; message?: string }[] }>("masivo", {
      metodo: "POST",
      cuerpo: { ids: [id], accion: "etiquetar", etiqueta_ids: etiquetas.map((e) => e.id), modo_etiquetas },
    });
    const fila = resultados[0];
    if (!fila?.ok) throw new ErrorBandeja(409, fila?.codigo ?? null, fila?.message ?? "No se pudo completar.");
  };
  await mandar(quitar, "quitar");
  try {
    await mandar(agregar, "agregar");
  } catch (error) {
    if (!quitar.length || (error instanceof ErrorBandeja && error.status === 401)) throw error;
    const ahora = await pedir<DetalleConversacion>(`conversaciones/${id}`).catch(() => null);
    const quedo = !ahora ? "Revisá cómo quedó." : ahora.etiquetas.length ? `Ahora tiene: ${enLista(ahora.etiquetas)}.` : "Ahora no tiene etiquetas.";
    const se = quitar.length === 1 ? "Se quitó" : "Se quitaron";
    throw new ErrorBandeja(409, "ETIQUETAS_A_MEDIAS", `${se} ${enLista(quitar)}, pero no se pudo agregar ${enLista(agregar)}: ${mensajeDeError(error)} ${quedo}`);
  }
}

/** El aviso de una conversación a la que se está yendo: el componente de la anterior ya no existe cuando se muestra. */
const alLlegar = new Map<string, Aviso>();
export const contarOtraAbierta = (id: string) => void alLlegar.set(id, { texto: "Ya había otra conversación abierta con este cliente: te llevamos ahí." });
olvidarConLaPersona(() => alLlegar.clear());

function avisoDe(error: unknown, yo: string): Aviso {
  const e = error instanceof ErrorBandeja ? error : null;
  if (!e) return { texto: mensajeDeError(error) };
  if (e.status === 401) return { texto: "", sesion: true };
  if (e.status === 0 || e.status >= 500) return { texto: `No sabemos si llegó a aplicarse. ${mensajeDeError(e)} Mirá cómo quedó antes de repetirlo.` };
  if (e.codigo === "CAMBIO_CONCURRENTE") {
    const quien = e.extra.asignado_a === yo ? "Ahora la tenés vos." : e.extra.asignado_nombre ? `Ahora la tiene ${e.extra.asignado_nombre}.` : "La conversación cambió mientras la mirabas.";
    return { texto: `${quien} Revisá y confirmá de nuevo si corresponde.` };
  }
  if (e.codigo === "BOT_RESPONDIENDO") return { texto: "El bot está terminando de responder." };
  if (e.codigo === "HAY_OTRA_ABIERTA" && e.extra.conversacion_id) return { texto: "Ya hay otra conversación abierta con este cliente.", ir: e.extra.conversacion_id };
  return { texto: mensajeDeError(e) };
}

function Franja({ aviso, ocupado, onReintentar, onTomar, onIr, onCerrar }: { aviso: Aviso; ocupado: boolean; onReintentar(): void; onTomar(): void; onIr(id: string): void; onCerrar?: () => void }) {
  if (aviso.sesion) return <AvisoSesion />;
  return (
    <div role="alert">
      <Nota tono="warn">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1">{aviso.texto}</p>
          {aviso.reintentar && (
            <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={onReintentar}>
              Reintentar
            </Button>
          )}
          {aviso.tomar && (
            <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={onTomar}>
              Tomar
            </Button>
          )}
          {aviso.ir && (
            <Button type="button" variant="outline" size="sm" onClick={() => onIr(aviso.ir!)}>
              Ir
            </Button>
          )}
          {onCerrar && (
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar el aviso" onClick={onCerrar}>
              <X aria-hidden />
            </Button>
          )}
        </div>
      </Nota>
    </div>
  );
}

type Boton = { id: IdAccion; texto: string; Icono: LucideIcon };

const BOTONES: readonly Boton[] = [
  { id: "tomar", texto: "Tomar", Icono: Hand },
  { id: "asignar", texto: "Asignar", Icono: UserRoundPlus },
  { id: "posponer", texto: "Posponer", Icono: Clock },
  { id: "devolver", texto: "Devolver al bot", Icono: Bot },
  { id: "etiquetar", texto: "Etiquetar", Icono: Tag },
  { id: "resolver", texto: "Resolver", Icono: CircleCheck },
  { id: "reabrir", texto: "Reabrir", Icono: RotateCcw },
];

/** Lo que esta persona puede hacer ahora con la conversación. */
export function accionesDe(detalle: DetalleConversacion, yo: string): readonly Boton[] {
  const { permisos, estado } = detalle;
  const se: Record<IdAccion, boolean> = {
    tomar: permisos.puede_tomar && !laAtendesVos(detalle, yo),
    asignar: permisos.puede_reasignar,
    posponer: permisos.puede_escribir && estado !== "BOT" && estado !== "CERRADA",
    devolver: permisos.puede_devolver,
    etiquetar: permisos.puede_escribir,
    resolver: permisos.puede_resolver,
    reabrir: permisos.puede_reabrir,
  };
  return BOTONES.filter((b) => se[b.id]);
}

function ConTexto({ boton: { texto, Icono }, principal, ocupado, onClick }: { boton: Boton; principal: boolean; ocupado: boolean; onClick(e: MouseEvent<HTMLButtonElement>): void }) {
  return (
    <Button type="button" size="sm" variant={principal ? "default" : "outline"} disabled={ocupado} onClick={onClick}>
      <Icono aria-hidden />
      {texto}
    </Button>
  );
}

/** Los botones de la conversación abierta. Se monta con ella: nada de acá pasa a otra. */
export function AccionesConversacion({ detalle, yo, soloLectura, onCambio, onIr, alPerderFoco, onCliente, onResuelta, ref }: Props) {
  const foco = useVolverFoco(alPerderFoco);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(() => alLlegar.get(detalle.id) ?? null);
  const [ocupado, setOcupado] = useState(false);
  /** Cambia cuando la API rechaza el resultado elegido: la lista se lee de nuevo y la elección se borra. */
  const [vezResultados, setVezResultados] = useState(0);
  /** El doble clic llega antes de que el botón se deshabilite. */
  const enVuelo = useRef(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    alLlegar.delete(detalle.id);
    return () => {
      vivo.current = false;
    };
  }, [detalle.id]);

  const botones = soloLectura ? [] : accionesDe(detalle, yo);

  function abrir(tipo: Dialogo["tipo"], desde: HTMLElement | null, sugerida?: string) {
    if (enVuelo.current) return;
    // Con un atajo puede no haber nada enfocado: al cerrar, el foco va al encabezado.
    foco.anotar(desde === document.body ? null : desde);
    setAviso(null);
    setDialogo({ tipo, visto: vistoDe(detalle), sugerida });
  }
  async function ejecutar(p: Peticion) {
    if (enVuelo.current) return;
    enVuelo.current = true;
    const sigue = desdeAca();
    setOcupado(true);
    setAviso(null);
    try {
      if ("etiquetas" in p) await cambiarEtiquetas(detalle.id, p.etiquetas);
      else await pedir(`conversaciones/${detalle.id}/${p.ruta}`, { metodo: p.metodo ?? "POST", cuerpo: p.cuerpo });
      onCambio();
      setDialogo(null);
      if (vivo.current && "ruta" in p && p.ruta === "resolver") onResuelta?.();
    } catch (error) {
      // Ya se está mirando otra: lo que respondió esta no mueve nada allá, y se cuenta al volver.
      if (vivo.current) tratar(error, p, sigue());
      else alLlegar.set(detalle.id, avisoDe(error, yo));
    } finally {
      enVuelo.current = false;
      setOcupado(false);
    }
  }

  /** `sigue`: la persona no hizo otra cosa desde que lo pidió. */
  function tratar(error: unknown, p: Peticion, sigue: boolean) {
    const e = error instanceof ErrorBandeja ? error : null;
    if (sigue && e?.codigo === "HAY_OTRA_ABIERTA" && e.extra.conversacion_id) {
      contarOtraAbierta(e.extra.conversacion_id);
      setDialogo(null);
      return onIr(e.extra.conversacion_id);
    }
    const nuevo = avisoDe(error, yo);
    if (e?.codigo === "BOT_RESPONDIENDO") nuevo.reintentar = p;
    if (e?.codigo === "CONVERSACION_CON_BOT") nuevo.tomar = true;
    if (e?.codigo === "FALTA_RESULTADO" || e?.codigo === "RESULTADO_INVALIDO") {
      nuevo.resultado = true;
      setVezResultados((v) => v + 1);
    }
    // La próxima confirmación va con lo que se acaba de contar.
    setDialogo((d) => {
      if (!d || ["CONVERSACION_CON_BOT", "CONVERSACION_CERRADA", "CONVERSACION_NO_ENCONTRADA", "ETIQUETAS_A_MEDIAS"].includes(e?.codigo ?? "")) return null;
      if (e?.codigo === "CAMBIO_CONCURRENTE" && e.extra.asignado_a !== undefined) return { ...d, visto: { ...d.visto, asignado: e.extra.asignado_a } };
      if (e?.codigo === "MENSAJE_NUEVO" && e.extra.ultimo_entrante_id !== undefined) return { ...d, visto: { ...d.visto, ultimo: e.extra.ultimo_entrante_id } };
      return d;
    });
    setAviso(nuevo);
    if (e?.status !== 401 && !nuevo.reintentar && !nuevo.resultado) onCambio();
  }

  const tomar = () => ejecutar({ ruta: "tomar", cuerpo: { asignado_visto: detalle.asignado?.usuario_id ?? null } });

  function elegir(id: IdAccion, desde: HTMLElement | null) {
    if (id === "tomar") void tomar();
    else if (id === "reabrir") void ejecutar({ ruta: "reabrir" });
    else abrir(id, desde);
  }
  const puede = (id: IdAccion) => botones.some((b) => b.id === id);
  useImperativeHandle(ref, () => ({
    elegir: (id) => puede(id) && elegir(id, document.activeElement as HTMLElement | null),
    recordar: (hasta) => puede("posponer") && abrir("posponer", document.activeElement as HTMLElement | null, hasta),
  }));

  const principal = botones.find((b) => b.id === "resolver") ?? botones.find((b) => b.id === "reabrir");
  const enMenu = botones.filter((b) => b !== principal).map((b): { id: string; etiqueta: string } => ({ id: b.id, etiqueta: b.texto }));
  if (onCliente) enMenu.push({ id: "cliente", etiqueta: "Ver los datos del cliente" });
  const franja = aviso && <Franja aviso={aviso} ocupado={ocupado} onReintentar={() => void ejecutar(aviso.reintentar!)} onTomar={() => void tomar()} onIr={onIr} onCerrar={dialogo ? undefined : () => setAviso(null)} />;

  return (
    <>
      {(botones.length > 0 || onCliente) && (
        <>
          <div data-ancho role="group" aria-label="Acciones de la conversación" className="hidden shrink-0 items-center gap-1 @lg:flex">
            {botones.map((b) =>
              b === principal || b.id === "tomar" ? (
                <ConTexto key={b.id} boton={b} principal={b === principal} ocupado={ocupado} onClick={(e) => elegir(b.id, e.currentTarget)} />
              ) : (
                <Button key={b.id} type="button" variant="ghost" size="icon-sm" aria-label={b.texto} title={b.texto} disabled={ocupado} onClick={(e) => elegir(b.id, e.currentTarget)}>
                  <b.Icono aria-hidden />
                </Button>
              ),
            )}
            {onCliente && (
              <Button type="button" variant="outline" size="sm" className="@7xl/marco:hidden" onClick={onCliente}>
                <UserRound aria-hidden />
                Cliente
              </Button>
            )}
          </div>
          <div data-angosto className="flex shrink-0 items-center gap-1 @lg:hidden">
            {principal && <ConTexto boton={principal} principal ocupado={ocupado} onClick={(e) => elegir(principal.id, e.currentTarget)} />}
            {enMenu.length > 0 && <MenuAcciones etiqueta="Más" acciones={enMenu} alElegir={(id, disparador) => (id === "cliente" ? onCliente!() : elegir(id as IdAccion, disparador))} />}
          </div>
        </>
      )}
      {franja && !dialogo && <div className="order-last w-full">{franja}</div>}
      {dialogo && (
        <DialogoAccion
          key={dialogo.tipo}
          dialogo={dialogo}
          alCerrarFoco={foco.alCerrar}
          detalle={detalle}
          ocupado={ocupado}
          aviso={franja}
          faltaResultado={Boolean(aviso?.resultado)}
          vezResultados={vezResultados}
          conSiguiente={Boolean(onResuelta)}
          onEjecutar={(p) => void ejecutar(p)}
          onCerrar={() => {
            setDialogo(null);
            setAviso(null);
          }}
        />
      )}
    </>
  );
}

type DialogoProps = {
  dialogo: Dialogo;
  alCerrarFoco(e: Event): void;
  detalle: DetalleConversacion;
  ocupado: boolean;
  aviso: ReactNode;
  faltaResultado: boolean;
  vezResultados: number;
  /** Se puede pasar a la siguiente al terminar. */
  conSiguiente: boolean;
  onEjecutar(p: Peticion): void;
  onCerrar(): void;
};

const TITULOS: Record<Dialogo["tipo"], [string, string]> = {
  asignar: ["Asignar la conversación", "Elegí una persona, un equipo o las dos cosas."],
  posponer: ["Posponer", "Sale de tu lista y vuelve cuando corresponda."],
  devolver: ["Devolver al bot", "El bot vuelve a contestarle al cliente y la conversación sale de tu lista."],
  etiquetar: ["Etiquetar", "Marcá las que van y desmarcá las que no."],
  resolver: ["Resolver la conversación", "Se cierra y deja de estar pendiente."],
};

const RECORDATORIO = ["Programar un recordatorio", "La conversación sale de tu lista y vuelve en la fecha que elijas. No se le manda nada al cliente."];

function DialogoAccion(props: DialogoProps) {
  const [titulo, detalle] = props.dialogo.sugerida ? RECORDATORIO : TITULOS[props.dialogo.tipo];
  const Cuerpo = { asignar: Asignar, posponer: Posponer, devolver: Devolver, etiquetar: Etiquetar, resolver: Resolver }[props.dialogo.tipo];
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !props.ocupado && props.onCerrar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md" onCloseAutoFocus={props.alCerrarFoco}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{detalle}</DialogDescription>
        </DialogHeader>
        <Cuerpo {...props} />
      </DialogContent>
    </Dialog>
  );
}

function Pie({ ocupado, onCerrar, children }: { ocupado: boolean; onCerrar(): void; children?: ReactNode }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCerrar} disabled={ocupado}>
        Cancelar
      </Button>
      {children}
    </DialogFooter>
  );
}

const alternar = (actual: Opcion | null, o: Opcion) => (actual?.id === o.id ? null : o);

function Asignar({ dialogo, ocupado, aviso, onEjecutar, onCerrar }: DialogoProps) {
  const [persona, setPersona] = useState<Opcion | null>(null);
  const [equipo, setEquipo] = useState<Opcion | null>(null);
  const cuerpo = { ...(persona && { usuario_id: persona.id }), ...(equipo && { equipo_id: equipo.id }), asignado_visto: dialogo.visto.asignado };
  return (
    <>
      <SelectorPersona elegida={persona?.id ?? null} onElegir={(o) => setPersona((a) => alternar(a, o))} />
      <SelectorEquipo elegido={equipo?.id ?? null} onElegir={(o) => setEquipo((a) => alternar(a, o))} />
      {aviso}
      <Pie ocupado={ocupado} onCerrar={onCerrar}>
        <Button type="button" disabled={ocupado || (!persona && !equipo)} onClick={() => onEjecutar({ ruta: "asignar", cuerpo })}>
          {ocupado ? "Asignando…" : "Asignar"}
        </Button>
      </Pie>
    </>
  );
}

function Devolver({ ocupado, aviso, onEjecutar, onCerrar }: DialogoProps) {
  return (
    <>
      {aviso}
      <Pie ocupado={ocupado} onCerrar={onCerrar}>
        <Button type="button" disabled={ocupado} onClick={() => onEjecutar({ ruta: "devolver-al-bot" })}>
          {ocupado ? "Devolviendo…" : "Devolver al bot"}
        </Button>
      </Pie>
    </>
  );
}

const HORA = 3_600_000;

/** Los atajos, en la hora de quien mira. */
function atajos(ahora: Date): [string, Date][] {
  const a9 = (dias: number) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + dias, 9);
  return [
    ["En 1 hora", new Date(ahora.getTime() + HORA)],
    ["Mañana", a9(1)],
    ["Lunes", a9((8 - ahora.getDay()) % 7 || 7)],
  ];
}

/** En la misma zona en la que se calculan los atajos y se lee el campo de fecha: la de quien mira. */
const cuando = (fecha: Date) => new Intl.DateTimeFormat("es-PY", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(fecha);

/** El valor de un `datetime-local`. */
const paraElCampo = (f: Date) => new Date(f.getTime() - f.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function Posponer({ dialogo, detalle, ocupado, aviso, onEjecutar, onCerrar }: DialogoProps) {
  const sugerida = dialogo.sugerida ? new Date(dialogo.sugerida) : null;
  const [fecha, setFecha] = useState(() => (sugerida ? paraElCampo(sugerida) : ""));
  const [opciones] = useState(() => atajos(new Date()));
  const [minimo] = useState(() => paraElCampo(new Date(Date.now() + 5 * 60_000)));
  const posponer = (como: object) => onEjecutar({ ruta: "posponer", cuerpo: { ...como, ultimo_entrante_visto: dialogo.visto.ultimo } });
  const elegida = fecha ? new Date(fecha) : null;
  const pospuesta = detalle.pospuesta_hasta_respuesta || Boolean(detalle.pospuesta_hasta);
  return (
    <>
      {pospuesta && (
        <Nota>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>{detalle.pospuesta_hasta ? `Pospuesta hasta el ${formatearFecha(detalle.pospuesta_hasta)}, ${formatearHora(new Date(detalle.pospuesta_hasta))}` : "Pospuesta hasta que el cliente conteste"}</p>
            <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => onEjecutar({ ruta: "posponer", metodo: "DELETE" })}>
              Quitar la pospuesta
            </Button>
          </div>
        </Nota>
      )}
      <div className="flex flex-col gap-1.5">
        {sugerida && (
          <Button type="button" className="h-auto justify-between gap-3 py-2 whitespace-normal" disabled={ocupado} onClick={() => posponer({ hasta: sugerida.toISOString() })}>
            <span>Lo que sugiere la IA</span>
            <span className="text-xs font-normal">{cuando(sugerida)}</span>
          </Button>
        )}
        {opciones.map(([texto, hasta]) => (
          // La hora se cuenta desde que se toca, no desde que se abrió.
          <Button key={texto} type="button" variant="outline" className="h-auto justify-between gap-3 py-2" disabled={ocupado} onClick={() => posponer({ hasta: (texto === "En 1 hora" ? new Date(Date.now() + HORA) : hasta).toISOString() })}>
            <span>{texto}</span>
            <span className="text-xs font-normal text-muted-foreground">{cuando(hasta)}</span>
          </Button>
        ))}
        <Button type="button" variant="outline" disabled={ocupado} onClick={() => posponer({ hasta_respuesta: true })}>
          Hasta que el cliente conteste
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="posponer-fecha">Fecha y hora</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="posponer-fecha" type="datetime-local" min={minimo} className="min-w-0 flex-1" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <Button type="button" disabled={ocupado || !elegida || Number.isNaN(elegida.getTime())} onClick={() => posponer({ hasta: elegida!.toISOString() })}>
            Posponer hasta esa fecha
          </Button>
        </div>
      </div>
      {aviso}
      <Pie ocupado={ocupado} onCerrar={onCerrar} />
    </>
  );
}

function Etiquetar({ detalle, ocupado, aviso, onEjecutar, onCerrar }: DialogoProps) {
  const [alAbrir] = useState(() => detalle.etiquetas.map(({ id, nombre }) => ({ id, nombre })));
  const [elegidas, setElegidas] = useState<Opcion[]>(alAbrir);
  function guardar() {
    const quitar = alAbrir.filter((a) => !elegidas.some((e) => e.id === a.id));
    const agregar = elegidas.filter((e) => !alAbrir.some((a) => a.id === e.id));
    if (!quitar.length && !agregar.length) return onCerrar();
    onEjecutar({ etiquetas: { quitar, agregar } });
  }
  return (
    <>
      <SelectorEtiquetas elegidas={elegidas} onElegir={(o) => setElegidas((a) => (a.some((e) => e.id === o.id) ? a.filter((e) => e.id !== o.id) : [...a, o]))} />
      {aviso}
      <Pie ocupado={ocupado} onCerrar={onCerrar}>
        <Button type="button" disabled={ocupado} onClick={guardar}>
          {ocupado ? "Guardando…" : "Guardar etiquetas"}
        </Button>
      </Pie>
    </>
  );
}

function Resolver({ dialogo, ocupado, aviso, faltaResultado, vezResultados, conSiguiente, onEjecutar, onCerrar }: DialogoProps) {
  // Sin ningún resultado configurado no hay nada que elegir: se confirma y listo.
  const hay = useLectura<Paginado<ResultadoCierre>>(`resultados-hay-${vezResultados}`, (signal) => pedir("resultados", { consulta: new URLSearchParams({ activos: "true", pagina: "1", tamanio: "1" }), signal }));
  const sinResultados = hay.datos?.total === 0;
  return (
    <>
      {!hay.datos && !hay.error && <Skeleton aria-label="Cargando resultados" className="h-20 w-full" />}
      {(Boolean(hay.error) || (hay.datos && !sinResultados)) && <CampoResultado key={vezResultados} marcado={faltaResultado} ocupado={ocupado} aviso={aviso} dialogo={dialogo} conSiguiente={conSiguiente} onEjecutar={onEjecutar} onCerrar={onCerrar} />}
      {sinResultados && <ConfirmarResolver ocupado={ocupado} aviso={aviso} dialogo={dialogo} conSiguiente={conSiguiente} onEjecutar={onEjecutar} onCerrar={onCerrar} />}
      {!hay.datos && !hay.error && <Pie ocupado={ocupado} onCerrar={onCerrar} />}
    </>
  );
}

type ConfirmarProps = Pick<DialogoProps, "dialogo" | "ocupado" | "aviso" | "conSiguiente" | "onEjecutar" | "onCerrar">;

/** De cada persona, como las de los avisos: vale desde la próxima vez que resuelva. */
function PasarALaSiguiente() {
  const { siguiente } = usePreferencias();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={siguiente} onClick={() => cambiarPreferencia({ siguiente: !siguiente })} />
      <Label htmlFor={id} className="font-normal">
        <span className="max-[48rem]:hidden">Al resolver, pasar a la siguiente</span>
        <span className="min-[48rem]:hidden">Al resolver, volver a la lista</span>
      </Label>
    </div>
  );
}

function ConfirmarResolver({ dialogo, ocupado, aviso, conSiguiente, onEjecutar, onCerrar, resultado }: ConfirmarProps & { resultado?: string }) {
  const cuerpo = { ...(resultado && { resultado_id: resultado }), ultimo_entrante_visto: dialogo.visto.ultimo, asignado_visto: dialogo.visto.asignado };
  return (
    <>
      {aviso}
      {conSiguiente && <PasarALaSiguiente />}
      <Pie ocupado={ocupado} onCerrar={onCerrar}>
        <Button type="button" disabled={ocupado} onClick={() => onEjecutar({ ruta: "resolver", cuerpo })}>
          {ocupado ? "Resolviendo…" : "Resolver"}
        </Button>
      </Pie>
    </>
  );
}

function CampoResultado({ marcado, ...props }: ConfirmarProps & { marcado: boolean }) {
  const [resultado, setResultado] = useState<Opcion | null>(null);
  return (
    <>
      <div role="group" aria-label="Resultado del cierre" data-marcado={marcado && !resultado} className={cn("rounded-lg", marcado && !resultado && "ring-2 ring-bad/60 ring-offset-2 ring-offset-background")}>
        <SelectorResultado elegido={resultado?.id ?? null} onElegir={(o) => setResultado((a) => alternar(a, o))} />
      </div>
      <ConfirmarResolver {...props} resultado={resultado?.id} />
    </>
  );
}
