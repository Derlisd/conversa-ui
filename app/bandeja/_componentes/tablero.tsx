"use client";

import { Undo2, X } from "lucide-react";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button, cn, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorState, Skeleton, Textarea } from "@/components/ui";
import { nombreDeConversacion } from "@/lib/contacto";
import { columnaDe, textoDeMonto } from "@/lib/bandeja/columnas";
import { tiempoRelativo } from "@/lib/bandeja/lista";
import type { ControlTablero } from "@/lib/bandeja/tablero";
import type { ColumnaTablero, Etapa } from "@/lib/bandeja/tipos";
import { AvisoSesion } from "./aviso-sesion";
import { EnCaida } from "./caida";
import { useAhora } from "./lista";
import { Tarjeta } from "./tarjeta";

const DESHACER_MS = 8_000;
const MOTIVO_MAXIMO = 200;

/** Menos de 48rem se ve una columna por vez y no se arrastra (el mismo corte de `MarcoBandeja`). */
const ANGOSTO = "(max-width: 47.99rem)";
function useAngosto() {
  return useSyncExternalStore(
    (f) => {
      const m = window.matchMedia?.(ANGOSTO);
      m?.addEventListener?.("change", f);
      return () => m?.removeEventListener?.("change", f);
    },
    () => window.matchMedia?.(ANGOSTO).matches ?? false,
    () => false,
  );
}

/** La tarjeta que se movió sola viaja desde donde estaba: una copia por encima, para que ninguna columna la recorte. */
function useVuelo(raiz: React.RefObject<HTMLElement | null>, antesDeMover: ControlTablero["antesDeMover"]) {
  const vuelo = useRef<{ id: string; desde: DOMRect; conFoco: boolean } | null>(null);
  const buscar = useCallback((id: string) => raiz.current?.querySelector<HTMLElement>(`[data-tarjeta="${id}"]`), [raiz]);
  useEffect(() => {
    antesDeMover.current = (id) => {
      const el = buscar(id);
      vuelo.current = el ? { id, desde: el.getBoundingClientRect(), conFoco: el.contains(document.activeElement) } : null;
    };
    return () => {
      antesDeMover.current = null;
    };
  }, [antesDeMover, buscar]);
  useLayoutEffect(() => {
    const pendiente = vuelo.current;
    if (!pendiente) return;
    vuelo.current = null;
    const el = buscar(pendiente.id);
    // En otra columna es otro nodo: quien la tenía enfocada con el teclado no vuelve al principio de la página.
    if (pendiente.conFoco) el?.querySelector<HTMLElement>("[data-fila]")?.focus({ preventScroll: true });
    if (!el || !el.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const { desde } = pendiente;
    const hasta = el.getBoundingClientRect();
    const copia = el.cloneNode(true) as HTMLElement;
    copia.removeAttribute("data-tarjeta");
    copia.querySelectorAll("[data-fila]").forEach((b) => b.removeAttribute("data-fila"));
    copia.setAttribute("aria-hidden", "true");
    copia.inert = true;
    Object.assign(copia.style, { position: "fixed", left: `${desde.left}px`, top: `${desde.top}px`, width: `${desde.width}px`, margin: "0", zIndex: "40", pointerEvents: "none", listStyle: "none" });
    raiz.current!.appendChild(copia);
    el.style.visibility = "hidden";
    const terminar = () => {
      copia.remove();
      el.style.visibility = "";
    };
    const animacion = copia.animate([{ transform: "translate(0, 0)" }, { transform: `translate(${hasta.left - desde.left}px, ${hasta.top - desde.top}px)` }], { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    animacion.onfinish = terminar;
    animacion.oncancel = terminar;
  });
}

type Aviso = { texto: string; mal?: boolean; deshacer?: { id: string; de: string; a: string } };

type Props = {
  tablero: ControlTablero;
  /** La conversación abierta en el cajón. */
  abierta: string | null;
  /** Falso en solo lectura. */
  puedeMover: boolean;
  onAbrir(id: string): void;
  hayFiltros: boolean;
  onLimpiar(): void;
  /** La búsqueda y los filtros. */
  children?: ReactNode;
};

export function VistaTablero({ tablero, abierta, puedeMover, onAbrir, hayFiltros, onLimpiar, children }: Props) {
  const { estado, mover, arrastre, cargarMas, reintentar, antesDeMover } = tablero;
  const { columnas } = estado;
  const ahora = useAhora(columnas);
  /** Con la banda de sin conexión arriba no se repite el aviso. */
  const enCaida = useContext(EnCaida) && Boolean(estado.caida);
  const angosto = useAngosto();
  const raiz = useRef<HTMLDivElement>(null);
  useVuelo(raiz, antesDeMover);

  const [elegida, setElegida] = useState<string | null>(null);
  const visible = columnas?.find((c) => c.etapa.id === elegida)?.etapa.id ?? columnas?.[0]?.etapa.id;
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [perdida, setPerdida] = useState<{ id: string; desde: string; destino: Etapa } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const porEnfocar = useRef<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(null), DESHACER_MS);
    return () => clearTimeout(reloj);
  }, [aviso]);

  const enfocar = useCallback((id: string) => raiz.current?.querySelector<HTMLElement>(`[data-fila="${id}"]`)?.focus(), []);
  useLayoutEffect(() => {
    const id = porEnfocar.current;
    if (!id) return;
    porEnfocar.current = null;
    enfocar(id);
  });

  // Los callbacks de las tarjetas no cambian de identidad: las que no cambiaron no se vuelven a dibujar.
  const actual = useRef({ columnas, mover });
  useLayoutEffect(() => {
    actual.current = { columnas, mover };
  });

  const nombreDe = useCallback((id: string) => {
    const t = columnaDe(actual.current.columnas ?? [], id)?.items.find((x) => x.id === id);
    return t ? nombreDeConversacion(t) : "el cliente";
  }, []);
  const etapaDe = (id: string) => actual.current.columnas?.find((c) => c.etapa.id === id)?.etapa;

  /** `desde`: la columna donde la persona la veía al decidir; si ya no está ahí, la API contesta que no en vez de pisar. */
  async function hacer(id: string, desde: string, destino: Etapa, motivo?: string) {
    const nombre = nombreDe(id);
    setAviso(null);
    setAnuncio(`Moviste la conversación de ${nombre} a ${destino.nombre}.`);
    const r = await actual.current.mover(id, destino.id, motivo, desde);
    if (!r) {
      // Todavía se está guardando el cambio anterior, o ya no está: lo anunciado no pasó.
      const texto = `No movimos la conversación de ${nombre}: probá de nuevo en un momento.`;
      setAnuncio(texto);
      return setAviso({ texto, mal: true });
    }
    if (r.ok) setAviso({ texto: `${nombre} pasó a ${destino.nombre}.`, deshacer: { id, de: destino.id, a: r.anterior } });
    else {
      setAnuncio(`No se movió la conversación de ${nombre}. ${r.error}`);
      setAviso({ texto: r.error, mal: true });
    }
  }

  const pedirMover = useCallback((id: string, destino: string) => {
    const origen = columnaDe(actual.current.columnas ?? [], id);
    const etapa = actual.current.columnas?.find((c) => c.etapa.id === destino)?.etapa;
    if (!origen || !etapa || origen.etapa.id === destino) return;
    porEnfocar.current = id;
    // `actual` es lo dibujado: lo que llegó durante el arrastre todavía no cuenta.
    if (etapa.tipo === "PERDIDA") setPerdida({ id, desde: origen.etapa.id, destino: etapa });
    else void hacer(id, origen.etapa.id, etapa);
    // `hacer` solo usa refs y setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function deshacer({ id, de, a }: NonNullable<Aviso["deshacer"]>) {
    setAviso(null);
    const etapa = etapaDe(a);
    const donde = columnaDe(actual.current.columnas ?? [], id)?.etapa.id;
    const tarde = "Alguien la movió después: la dejamos donde está.";
    if (!etapa || (donde && donde !== de)) return setAviso({ texto: tarde, mal: true });
    porEnfocar.current = id;
    const r = await actual.current.mover(id, a, undefined, de);
    if (!r) return;
    if (r.ok) setAnuncio(`Deshecho: la conversación volvió a ${etapa.nombre}.`);
    else setAviso({ texto: r.cambio ? tarde : r.error, mal: true });
  }

  const terminarArrastre = useCallback(() => {
    setArrastrada(null);
    setSobre(null);
    arrastre(false);
  }, [arrastre]);
  const alArrastre = useCallback(
    (id: string | null) => {
      if (id === null) return terminarArrastre();
      arrastre(true);
      setArrastrada(id);
    },
    [arrastre, terminarArrastre],
  );
  // Si la pantalla se va en medio de un arrastre, lo retenido no queda trabado.
  useEffect(() => () => arrastre(false), [arrastre]);

  const soltar = (e: DragEvent, destino: string) => {
    e.preventDefault();
    const id = arrastrada ?? e.dataTransfer.getData("text/plain");
    terminarArrastre();
    if (id) pedirMover(id, destino);
  };

  const alTeclear = useCallback(
    (e: KeyboardEvent, id: string) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const cols = actual.current.columnas ?? [];
      const col = cols.findIndex((c) => c.items.some((t) => t.id === id));
      if (col < 0) return;
      const fila = cols[col].items.findIndex((t) => t.id === id);
      const paso = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (paso && e.shiftKey && puedeMover) {
        e.preventDefault();
        const destino = cols[col + paso];
        if (destino) pedirMover(id, destino.etapa.id);
      } else if (paso) {
        e.preventDefault();
        for (let i = col + paso; cols[i]; i += paso) {
          const t = cols[i].items[Math.min(fila, cols[i].items.length - 1)];
          if (t) return void enfocar(t.id);
        }
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const t = cols[col].items[fila + (e.key === "ArrowDown" ? 1 : -1)];
        if (t) enfocar(t.id);
      } else if (e.key.toLowerCase() === "m" && puedeMover && !e.shiftKey) {
        e.preventDefault();
        setMenu(id);
      }
    },
    [puedeMover, pedirMover, enfocar],
  );

  const etapas = columnas?.map((c) => c.etapa) ?? [];
  const sinNada = columnas !== null && columnas.every((c) => c.total === 0);

  return (
    <div ref={raiz} className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-line bg-surface px-3 py-2 @3xl:flex-row @3xl:flex-wrap @3xl:items-center">{children}</div>
      {estado.sesionVencida && <AvisoSesion />}
      {estado.error && columnas && !estado.sesionVencida && !enCaida && (
        <p role="alert" className="shrink-0 bg-bad-soft px-4 py-2 text-sm text-bad-ink">
          {estado.error}
        </p>
      )}
      {sinNada && (
        <p className="flex shrink-0 flex-wrap items-center gap-2 px-4 pt-3 text-sm text-muted-foreground">
          {hayFiltros ? "Ninguna conversación coincide con lo que buscás." : "Todavía no hay conversaciones en el tablero: aparecen cuando un cliente escribe."}
          {hayFiltros && (
            <Button type="button" variant="outline" size="sm" onClick={onLimpiar}>
              Limpiar filtros
            </Button>
          )}
        </p>
      )}
      {!columnas && estado.fase === "error" ? (
        <ErrorState className="my-auto" titulo="No pudimos cargar el tablero" error={estado.error} onReintentar={reintentar} />
      ) : !columnas ? (
        <div role="status" aria-label="Cargando el tablero" className="flex min-h-0 flex-1 gap-3 overflow-hidden p-3">
          {[3, 2, 4, 1].map((cuantas, i) => (
            <div key={i} className={cn("w-full shrink-0 flex-col gap-2 @3xl:w-72", i ? "hidden @3xl:flex" : "flex")}>
              <Skeleton className="h-10" />
              {Array.from({ length: cuantas }, (_, n) => (
                <Skeleton key={n} className="h-32" />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="Etapas" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface px-2 py-1.5 @3xl:hidden">
            {columnas.map(({ etapa, total }) => (
              <button
                key={etapa.id}
                type="button"
                role="tab"
                id={`tab-${etapa.id}`}
                aria-selected={etapa.id === visible}
                aria-controls={`etapa-${etapa.id}`}
                onClick={() => setElegida(etapa.id)}
                className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/50", etapa.id === visible ? "bg-muted text-ink ring-1 ring-line" : "text-muted-foreground")}
              >
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: etapa.color }} />
                {etapa.nombre}
                <span className="text-xs tabular-nums">{total}</span>
              </button>
            ))}
          </div>
          <div className={cn("flex min-h-0 flex-1 gap-3 p-3 @3xl:overflow-x-auto", abierta && "@3xl:pr-[min(46rem,70%)]")}>
            {columnas.map((columna) => (
              <Columna key={columna.etapa.id} columna={columna} visible={columna.etapa.id === visible} sobre={sobre === columna.etapa.id} pidiendo={estado.pidiendo.has(columna.etapa.id)} onMas={cargarMas}
                onSobre={arrastrada ? (e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setSobre(columna.etapa.id);
                } : undefined}
                onFuera={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((s) => (s === columna.etapa.id ? null : s));
                }}
                onSoltar={(e) => soltar(e, columna.etapa.id)}
              >
                {columna.items.map((t) => (
                  <Tarjeta
                    key={t.id}
                    tarjeta={t}
                    etapaId={columna.etapa.id}
                    etapas={etapas}
                    abierta={t.id === abierta}
                    hace={t.ultimo_mensaje_en ? tiempoRelativo(t.ultimo_mensaje_en, ahora) : ""}
                    ahora={ahora}
                    marca={estado.marcas.get(t.id)}
                    puedeMover={puedeMover}
                    arrastrable={puedeMover && !angosto}
                    arrastrada={arrastrada === t.id}
                    menuAbierto={menu === t.id}
                    onMenu={setMenu}
                    onAbrir={onAbrir}
                    onMover={pedirMover}
                    onTecla={alTeclear}
                    onArrastre={alArrastre}
                  />
                ))}
              </Columna>
            ))}
          </div>
        </>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>
      {aviso && (
        <div role={aviso.mal ? "alert" : "status"} className={cn("fixed bottom-4 left-1/2 z-40 flex w-[min(28rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover px-3 py-2.5 text-sm shadow-lg", aviso.mal ? "border-bad" : "border-line")}>
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          {aviso.deshacer && (
            <Button type="button" variant="outline" size="sm" onClick={() => void deshacer(aviso.deshacer!)}>
              <Undo2 aria-hidden />
              Deshacer
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar el aviso" onClick={() => setAviso(null)}>
            <X aria-hidden />
          </Button>
        </div>
      )}
      {perdida && (
        <MotivoDePerdida
          etapa={perdida.destino}
          nombre={nombreDe(perdida.id)}
          onCancelar={() => {
            const { id } = perdida;
            setPerdida(null);
            setTimeout(() => enfocar(id));
          }}
          onConfirmar={(motivo) => {
            const { id, desde, destino } = perdida;
            setPerdida(null);
            porEnfocar.current = id;
            void hacer(id, desde, destino, motivo || undefined);
          }}
        />
      )}
    </div>
  );
}

type PropsColumna = {
  columna: ColumnaTablero;
  visible: boolean;
  sobre: boolean;
  pidiendo: boolean;
  onMas(etapa: string): void;
  onSobre?(e: DragEvent): void;
  onFuera(e: DragEvent): void;
  onSoltar(e: DragEvent): void;
  children: ReactNode;
};

function Columna({ columna: { etapa, total, montos, items, siguiente }, visible, sobre, pidiendo, onMas, onSobre, onFuera, onSoltar, children }: PropsColumna) {
  return (
    <section
      id={`etapa-${etapa.id}`}
      aria-label={`${etapa.nombre}, ${total} ${total === 1 ? "conversación" : "conversaciones"}`}
      data-etapa={etapa.id}
      onDragEnter={onSobre}
      onDragOver={onSobre}
      onDragLeave={onFuera}
      onDrop={onSoltar}
      className={cn("min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-xl bg-muted/60 @3xl:flex @3xl:w-72", visible ? "flex" : "hidden", sobre && "bg-primary/10 outline-2 -outline-offset-2 outline-primary outline-dashed")}
    >
      {/* El color lo eligió la empresa: es un dato, no parte del tema. */}
      <span aria-hidden className="h-1 shrink-0" style={{ backgroundColor: etapa.color }} />
      <header className="shrink-0 px-3 pt-2 pb-1.5">
        <h2 className="flex items-baseline gap-2 text-sm font-semibold">
          <span className="truncate">{etapa.nombre}</span>
          <span className="rounded-full bg-surface px-1.5 text-xs text-muted-foreground tabular-nums">{total}</span>
          {etapa.tipo !== "ABIERTA" && <span className="ml-auto shrink-0 text-[11px] font-normal text-muted-foreground">últimos 30 días</span>}
        </h2>
        <p className="min-h-5 truncate text-sm font-medium text-muted-foreground tabular-nums">{montos.map(textoDeMonto).join(" · ")}</p>
      </header>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        onScroll={(e) => {
          const c = e.currentTarget;
          if (siguiente && c.scrollHeight - c.scrollTop - c.clientHeight < 240) onMas(etapa.id);
        }}
      >
        <ul aria-label={etapa.nombre} className="flex flex-col gap-2">
          {children}
        </ul>
        {!items.length && <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-muted-foreground">Nada acá por ahora</p>}
        {siguiente && (
          <Button type="button" variant="ghost" size="sm" className="mt-2 w-full" disabled={pidiendo} onClick={() => onMas(etapa.id)}>
            {pidiendo ? "Cargando…" : "Ver más"}
          </Button>
        )}
      </div>
    </section>
  );
}

function MotivoDePerdida({ etapa, nombre, onCancelar, onConfirmar }: { etapa: Etapa; nombre: string; onCancelar(): void; onConfirmar(motivo: string): void }) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(a) => !a && onCancelar()}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>
            Pasar a {etapa.nombre} la conversación de {nombre}
          </DialogTitle>
          <DialogDescription>Si anotás por qué, después sabés qué mejorar. No se le manda nada al cliente.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirmar(motivo.trim());
          }}
        >
          <Textarea aria-label="Motivo (opcional)" placeholder="Motivo (opcional): precio, no respondió, compró en otro lado…" maxLength={MOTIVO_MAXIMO} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancelar}>
              Cancelar
            </Button>
            <Button type="submit">Pasar a {etapa.nombre}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
