"use client";

import { ArrowUpDown, ListChecks, Search, TriangleAlert } from "lucide-react";
import { useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { ErrorBandeja, mensajeDeError } from "@/lib/bandeja/errores";
import { desdeAca } from "@/lib/bandeja/gestos";
import { tiempoRelativo, type useListaBandeja } from "@/lib/bandeja/lista";
import type { TiempoReal } from "@/lib/bandeja/tiempo-real";
import type { ContadoresBandeja, FilaBandeja, OrdenLista, Pestania } from "@/lib/bandeja/tipos";
import type { EstadoUrl } from "@/lib/bandeja/url";
import { AvisoSesion } from "./aviso-sesion";
import { EnCaida } from "./caida";
import { Fila } from "./fila";
import { BarraMasiva } from "./masivo";
import { PESTANIAS } from "./navegacion-bandeja";

const ORDENES: Record<OrdenLista, string> = { prioridad: "Prioridad", antiguas: "Más antiguas esperando", recientes: "Más recientes" };

const VACIOS: Record<Pestania, [titulo: string, descripcion: string]> = {
  mias: ["No tenés conversaciones asignadas", "Cuando tomes una o te la asignen, aparece acá."],
  sin_asignar: ["Nada esperando que alguien lo tome", "Las conversaciones derivadas sin responsable aparecen acá."],
  equipo: ["Tu equipo está al día", "Acá aparecen las conversaciones abiertas de tus equipos."],
  todas: ["No hay conversaciones abiertas", "Cuando haya conversaciones abiertas, aparecen acá."],
  bot: ["El bot no está atendiendo a nadie ahora", "Mientras el bot conversa, podés seguirlo y tomar la conversación desde acá."],
  pospuestas: ["No hay conversaciones pospuestas", "Las que pospongas vuelven solas a la lista."],
  cerradas: ["Todavía no hay conversaciones cerradas", "Al resolver una conversación queda guardada acá."],
};

/** Errores que se arreglan quitando filtros, vista y orden. */
const DE_FILTROS = ["FILTROS_INVALIDOS", "ORDEN_INVALIDO", "VISTA_NO_ENCONTRADA"];

/** El instante para «hace cuánto»: avanza cada minuto y cada vez que llegan filas. */
export function useAhora(filas: unknown) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const tic = () => setAhora(Date.now());
    const enseguida = setTimeout(tic, 0);
    const cada = setInterval(tic, 60_000);
    return () => {
      clearTimeout(enseguida);
      clearInterval(cada);
    };
  }, [filas]);
  return ahora;
}

/** Escribe `q` 300 ms después de la última tecla. Si la URL cambia por fuera (Atrás, «Limpiar filtros»), la caja la sigue. */
export function Buscador({ q, onBuscar }: { q: string; onBuscar(q: string): void }) {
  const [texto, setTexto] = useState(q);
  const [visto, setVisto] = useState(q);
  if (q !== visto) {
    setVisto(q);
    if (q !== texto.trim()) setTexto(q);
  }
  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === q) return;
    const espera = setTimeout(() => onBuscar(limpio), 300);
    return () => clearTimeout(espera);
  }, [texto, q, onBuscar]);
  return (
    <div className="relative">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label="Buscar en las conversaciones" placeholder="Nombre, teléfono o mensaje" maxLength={100} value={texto} onChange={(e) => setTexto(e.target.value)} className="pl-8" />
    </div>
  );
}

/** Carga la página siguiente cuando el final está por verse. */
function AlLlegarAlFinal({ onLlegar }: { onLlegar(): void }) {
  const marca = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !marca.current) return;
    const observador = new IntersectionObserver(([e]) => e.isIntersecting && onLlegar(), { rootMargin: "200px" });
    observador.observe(marca.current);
    return () => observador.disconnect();
  }, [onLlegar]);
  return <div ref={marca} aria-hidden className="h-px" />;
}

function Esqueletos() {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando…">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex gap-2.5 border-b border-line/60 px-3 py-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

type Props = {
  url: EstadoUrl;
  lista: ReturnType<typeof useListaBandeja>;
  soloLectura: boolean;
  /** Lo que la API le deja hacer a la persona; sin el dato se ofrece todo, y la API decide. */
  permisos?: ContadoresBandeja["permisos"];
  /** Mientras el cursor está sobre las filas, lo que llega en vivo no las cambia de lugar. */
  quietud?: TiempoReal["quietud"];
  onBuscar(q: string): void;
  onOrdenar(orden: OrdenLista): void;
  onLimpiar(): void;
  onAbrir(id: string): void;
  /** Después de tomar una conversación; `seguir`: la persona no hizo otra cosa mientras tanto. */
  onTomada(fila: FilaBandeja, seguir: boolean): void;
  /** El nombre de la vista aplicada, en lugar del de la pestaña. */
  titulo?: string;
  /** Botones del encabezado (filtros). */
  acciones?: ReactNode;
  /** Los filtros activos, entre la búsqueda y las filas. */
  children?: ReactNode;
  /** Después de una acción masiva. */
  onHecho(): void;
};

export function Lista({ url, lista, quietud, soloLectura, permisos, onBuscar, onOrdenar, onLimpiar, onAbrir, onTomada, titulo, acciones, children, onHecho }: Props) {
  const { estado, despachar, cargarMas, recargar } = lista;
  const { items, fase } = estado;
  const enCaida = useContext(EnCaida) && Boolean(estado.caida);
  const ahora = useAhora(items);
  const [tomando, setTomando] = useState<ReadonlySet<string>>(new Set());
  const [aviso, setAviso] = useState<{ texto: string; clave?: string } | null>(null);
  const [sinSesion, setSinSesion] = useState(false);
  const hayFiltros = Boolean(url.vista) || Object.keys(url.filtros).length > 0;
  const puedeTomar = url.pestania === "bot" && !soloLectura && permisos?.puede_tomar !== false;

  async function tomar(fila: FilaBandeja) {
    setTomando((t) => new Set(t).add(fila.id));
    // Si al contestar ya está en otra cosa, no se arrastra a la persona de vuelta.
    const sigue = desdeAca();
    setAviso(null);
    setSinSesion(false);
    try {
      await pedir(`conversaciones/${fila.id}/tomar`, { metodo: "POST", cuerpo: { asignado_visto: fila.asignado?.usuario_id ?? null } });
      onTomada(fila, sigue());
    } catch (error) {
      const e = error instanceof ErrorBandeja ? error : null;
      let texto = mensajeDeError(error);
      if (e?.status === 401) return setSinSesion(true);
      if (e?.codigo === "CONVERSACION_NO_ENCONTRADA") {
        despachar({ tipo: "quitar", id: fila.id });
        texto = "Esa conversación ya no está disponible.";
      } else if (e?.codigo === "BOT_RESPONDIENDO") texto = "El bot está terminando de responder. Probá de nuevo.";
      else if (e?.codigo === "CAMBIO_CONCURRENTE") texto = `${e.extra.asignado_nombre ?? "Otra persona"} ya la está atendiendo.`;
      setAviso({ texto, clave: estado.clave });
      // Algo cambió del otro lado: la lista se pone al día.
      // Sin habilitar o en otro modo, el error tiene que llegar a la lista: es la que vuelve a preguntar al servidor.
      const deModo = e?.codigo === "BANDEJA_SOLO_ADMIN" || e?.codigo === "BANDEJA_EN_MODO_CHATWOOT";
      if (deModo || (e?.status === 409 && e.codigo !== "BOT_RESPONDIENDO")) recargar();
    } finally {
      setTomando((t) => new Set([...t].filter((id) => id !== fila.id)));
    }
  }
  // `Fila` está memorizada: recibe siempre la misma función.
  const tomarActual = useRef(tomar);
  useEffect(() => {
    tomarActual.current = tomar;
  });
  const [alTomar] = useState(() => (fila: FilaBandeja) => void tomarActual.current(fila));

  // Selección: la casilla, «x» sobre la fila, Mayús para un tramo y Escape para soltar.
  const [eligiendo, setEligiendo] = useState(false);
  const seleccionando = eligiendo || estado.seleccion.size > 0;
  const ancla = useRef<string | null>(null);
  function seleccionar(id: string, tramo: boolean) {
    const ids = items.map((f) => f.id);
    const desde = tramo && ancla.current ? ids.indexOf(ancla.current) : -1;
    const hasta = ids.indexOf(id);
    if (desde >= 0 && hasta >= 0) despachar({ tipo: "marcar", ids: ids.slice(Math.min(desde, hasta), Math.max(desde, hasta) + 1) });
    else despachar({ tipo: "seleccionar", id });
    ancla.current = id;
  }
  const seleccionarActual = useRef(seleccionar);
  useEffect(() => {
    seleccionarActual.current = seleccionar;
  });
  const [alSeleccionar] = useState(() => (id: string, tramo: boolean) => seleccionarActual.current(id, tramo));

  function soltar() {
    setEligiendo(false);
    despachar({ tipo: "limpiarSeleccion" });
  }

  function alTeclear(e: KeyboardEvent<HTMLUListElement>) {
    if (soloLectura || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape" && seleccionando) soltar();
    else if (e.key === "x") {
      const id = (e.target as Element).closest("li")?.querySelector<HTMLElement>("[data-fila]")?.dataset.fila;
      if (id) alSeleccionar(id, false);
    }
  }

  const orden = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={`Orden: ${ORDENES[url.orden]}`} className="text-muted-foreground">
          <ArrowUpDown aria-hidden />
          {/* Con una vista aplicada manda su nombre: el orden queda en el ícono (y en su etiqueta accesible). */}
          {!titulo && <span className="max-w-24 truncate">{ORDENES[url.orden]}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={url.orden} onValueChange={(v) => onOrdenar(v as OrdenLista)}>
          {(Object.keys(ORDENES) as OrdenLista[])
            .filter((o) => !(url.pestania === "cerradas" && o === "prioridad"))
            .map((o) => (
              <DropdownMenuRadioItem key={o} value={o}>
                {ORDENES[o]}
              </DropdownMenuRadioItem>
            ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  function cuerpo() {
    if (fase === "cargando") return <Esqueletos />;
    if (fase === "error") {
      if (estado.sesionVencida) return null;
      if (enCaida) return <Esqueletos />;
      const deFiltros = DE_FILTROS.includes(estado.codigo ?? "");
      return <ErrorState error={estado.error} onReintentar={
            deFiltros
              ? () => {
                  onLimpiar();
                  // Sin nada que limpiar la consulta no cambia: se vuelve a pedir igual.
                  recargar();
                }
              : recargar
          } etiquetaReintentar={deFiltros ? "Limpiar filtros" : "Reintentar"} descripcion="No pudimos leer las conversaciones." />;
    }
    const [titulo, descripcion] = VACIOS[url.pestania];
    return (
      <>
        {!items.length && !estado.error && (
          <EmptyState
            titulo={titulo}
            descripcion={hayFiltros ? "Con la búsqueda y los filtros de ahora no aparece ninguna." : descripcion}
            accion={hayFiltros ? { etiqueta: "Limpiar filtros", onClick: onLimpiar } : undefined}
          />
        )}
        {items.length > 0 && (
          <ul aria-label="Conversaciones" onKeyDown={alTeclear}>
            {items.map((f) => (
              <Fila
                key={f.id}
                fila={f}
                abierta={f.id === url.conversacion}
                hace={f.ultimo_mensaje_en ? tiempoRelativo(f.ultimo_mensaje_en, ahora) : ""}
                onAbrir={onAbrir}
                onTomar={puedeTomar ? alTomar : undefined}
                tomando={tomando.has(f.id)}
                onSeleccionar={soloLectura ? undefined : alSeleccionar}
                seleccionada={estado.seleccion.has(f.id)}
                seleccionando={seleccionando}
              />
            ))}
          </ul>
        )}
        {estado.error && !estado.sesionVencida && !enCaida && (
          <p role="alert" className="flex items-center justify-center gap-2 px-3 pt-3 text-sm text-bad-ink">
            <TriangleAlert aria-hidden className="size-4" />
            {estado.error}
          </p>
        )}
        {estado.siguiente ? (
          <div className="flex justify-center p-3">
            <Button type="button" variant="outline" size="sm" disabled={fase === "cargandoMas"} onClick={cargarMas}>
              {fase === "cargandoMas" ? "Cargando…" : "Cargar más"}
            </Button>
          </div>
        ) : (
          estado.error &&
          !enCaida &&
          !estado.sesionVencida && (
            <div className="flex justify-center p-3">
              <Button type="button" variant="outline" size="sm" onClick={recargar}>
                Reintentar
              </Button>
            </div>
          )
        )}
        {/* Después de un fallo no se insiste solo: queda el botón. */}
        {estado.siguiente && !estado.error && fase === "listo" && <AlLlegarAlFinal onLlegar={cargarMas} />}
      </>
    );
  }

  return (
    <>
      <div className="flex shrink-0 flex-col gap-2 border-b border-line px-3 pt-2 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2 data-titulo-lista tabIndex={-1} className="min-w-0 flex-1 truncate text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{titulo ?? PESTANIAS[url.pestania].nombre}</h2>
          <div className="flex shrink-0 items-center">
            {!soloLectura && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Seleccionar varias"
                aria-pressed={seleccionando}
                onClick={() => (seleccionando ? soltar() : setEligiendo(true))}
                className={seleccionando ? "text-primary" : "text-muted-foreground"}
              >
                <ListChecks aria-hidden />
              </Button>
            )}
            {acciones}
            {orden}
          </div>
        </div>
        <Buscador q={url.filtros.q ?? ""} onBuscar={onBuscar} />
      </div>
      {children}
      {(estado.sesionVencida || sinSesion) && (
        <AvisoSesion
          onReintentar={() => {
            setSinSesion(false);
            recargar();
          }}
        />
      )}
      {aviso && aviso.clave === estado.clave && (
        <p role="alert" className="bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {aviso.texto}
        </p>
      )}
      {estado.parcial && fase !== "cargando" && <p className="bg-info-soft px-3 py-2 text-xs font-medium text-info-ink">La búsqueda es muy amplia: afinala</p>}
      {/* La `key` vuelve arriba al cambiar de consulta; recargar la misma no mueve el scroll. */}
      <div className="relative flex min-h-0 flex-1 flex-col" {...quietud}>
        {/* Por encima y sin ocupar lugar: aparecer no mueve las filas. */}
        {estado.enEspera && (
          <Button type="button" size="sm" className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full shadow-md" onClick={() => despachar({ tipo: "acomodar" })}>
            <ArrowUpDown aria-hidden />
            Hay cambios: actualizar
          </Button>
        )}
        <div key={estado.clave} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {cuerpo()}
        </div>
      </div>
      {!soloLectura && <BarraMasiva lista={lista} puedeAsignar={permisos?.puede_reasignar !== false} onHecho={onHecho} onSoltar={() => setEligiendo(false)} />}
    </>
  );
}
