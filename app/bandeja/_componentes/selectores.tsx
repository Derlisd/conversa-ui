"use client";

import { Check } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, cn, Input, Skeleton } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { fallaDe, mensajeDeError, type Falla } from "@/lib/bandeja/errores";
import type { Equipo, Etiqueta, Paginado, Persona, ResultadoCierre } from "@/lib/bandeja/tipos";

export type Opcion = { id: string; nombre: string };

/** Lo que devuelve una lectura, con su estado. `clave` distingue una consulta de otra; `espera`, los ms antes de pedir. */
export function useLectura<T>(clave: string, leer: (signal: AbortSignal) => Promise<T>, espera = 0) {
  const [vez, setVez] = useState(0);
  const [resultado, setResultado] = useState<{ clave: string; datos?: T; error?: string; caida?: Falla } | null>(null);
  const pedido = `${clave}#${vez}`;
  useEffect(() => {
    const control = new AbortController();
    const reloj = setTimeout(() => {
      leer(control.signal).then(
        (datos) => !control.signal.aborted && setResultado({ clave: pedido, datos }),
        (error) => !control.signal.aborted && setResultado({ clave: pedido, error: mensajeDeError(error), caida: fallaDe(error) }),
      );
    }, espera);
    return () => {
      clearTimeout(reloj);
      control.abort();
    };
    // `leer` queda descrito por la clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);
  // Mientras llega lo nuevo quedan las opciones anteriores: la lista no parpadea al escribir.
  return {
    datos: resultado?.datos,
    error: resultado?.clave === pedido ? resultado.error : undefined,
    caida: resultado?.clave === pedido ? resultado.caida : undefined,
    cargando: resultado?.clave !== pedido,
    reintentar: () => setVez((v) => v + 1),
  };
}

/** Los botones de filtro y de opción: apretado o no. */
export function Pulsador({ apretado, onClick, children, className }: { apretado: boolean; onClick(): void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={apretado}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium outline-none pointer-coarse:py-2",
        "focus-visible:ring-2 focus-visible:ring-primary/40",
        apretado ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:bg-accent hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Flechas arriba y abajo entre el buscador y las opciones. */
function moverConFlechas(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const paradas = [...e.currentTarget.querySelectorAll<HTMLElement>("input, [data-opcion]")];
  const siguiente = paradas[paradas.indexOf(e.target as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)];
  if (!siguiente) return;
  e.preventDefault();
  siguiente.focus();
}

type ListaProps = {
  /** En plural y minúscula: «personas». */
  que: string;
  q: string;
  onBuscar(q: string): void;
  opciones: (Opcion & { detalle?: string })[];
  elegidas: string[];
  onElegir(opcion: Opcion): void;
  lectura: { cargando: boolean; error?: string; reintentar(): void; hay: boolean };
  /** Hay más de las que se muestran. */
  hayMas?: boolean;
};

function ListaElegible({ que, q, onBuscar, opciones, elegidas, onElegir, lectura, hayMas }: ListaProps) {
  return (
    <div className="flex flex-col gap-1.5" onKeyDown={moverConFlechas}>
      <Input type="search" aria-label={`Buscar ${que}`} placeholder={`Buscar ${que}`} maxLength={100} value={q} onChange={(e) => onBuscar(e.target.value)} />
      <div className="max-h-44 overflow-y-auto overscroll-contain">
        {opciones.map((o) => {
          const elegida = elegidas.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              data-opcion
              aria-pressed={elegida}
              onClick={() => onElegir({ id: o.id, nombre: o.nombre })}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent aria-pressed:font-semibold aria-pressed:text-brand-dark dark:aria-pressed:text-brand-light pointer-coarse:py-2.5"
            >
              <span className="min-w-0 flex-1 truncate">{o.nombre}</span>
              {o.detalle && <span className="shrink-0 text-xs font-normal text-muted-foreground">{o.detalle}</span>}
              <Check aria-hidden className={cn("size-4 shrink-0", !elegida && "invisible")} />
            </button>
          );
        })}
        {lectura.cargando && !lectura.hay && (
          <div role="status" aria-label={`Cargando ${que}`} className="flex flex-col gap-2 p-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        )}
        {!lectura.cargando && !lectura.error && !opciones.length && <p className="px-2 py-1.5 text-sm text-muted-foreground">{q ? "Nada con esa búsqueda." : `Todavía no hay ${que}.`}</p>}
      </div>
      {lectura.error && (
        <div role="alert" className="flex items-center justify-between gap-2 text-sm text-bad-ink">
          {lectura.error}
          <Button type="button" variant="ghost" size="sm" onClick={lectura.reintentar}>
            Reintentar
          </Button>
        </div>
      )}
      {hayMas && <p className="px-2 text-xs text-muted-foreground">Hay más: escribí para encontrarlas.</p>}
    </div>
  );
}

/** Una página de la búsqueda en el servidor. */
function useBusqueda<T>(ruta: string, fijos?: Record<string, string>) {
  const [q, setQ] = useState("");
  const limpio = q.trim();
  const lectura = useLectura<Paginado<T>>(
    `${ruta}?${limpio}`,
    (signal) => pedir(ruta, { consulta: new URLSearchParams({ ...fijos, ...(limpio && { q: limpio }), pagina: "1", tamanio: "20" }), signal }),
    limpio ? 250 : 0,
  );
  const items = lectura.datos?.items ?? [];
  return { q, setQ, items, hayMas: (lectura.datos?.total ?? 0) > items.length, lectura: { ...lectura, hay: Boolean(lectura.datos) } };
}

export function SelectorPersona({ elegida, onElegir }: { elegida: string | null; onElegir(persona: Opcion): void }) {
  const { q, setQ, items, hayMas, lectura } = useBusqueda<Persona>("personas");
  const opciones = items.map((p) => ({ id: p.usuario_id, nombre: p.nombre, detalle: p.conectado && p.estado === "DISPONIBLE" ? "Disponible" : "Ausente" }));
  return <ListaElegible que="personas" q={q} onBuscar={setQ} opciones={opciones} elegidas={elegida ? [elegida] : []} onElegir={onElegir} lectura={lectura} hayMas={hayMas} />;
}

/** Los equipos llegan todos juntos: se buscan sobre la lista completa. */
export function SelectorEquipo({ elegido, onElegir }: { elegido: string | null; onElegir(equipo: Opcion): void }) {
  const [q, setQ] = useState("");
  const lectura = useLectura<Equipo[]>("equipos", (signal) => pedir("equipos", { signal }));
  const buscado = q.trim().toLocaleLowerCase("es");
  const opciones = (lectura.datos ?? []).filter((e) => e.nombre.toLocaleLowerCase("es").includes(buscado) && (e.utilizable || e.id === elegido));
  return <ListaElegible que="equipos" q={q} onBuscar={setQ} opciones={opciones} elegidas={elegido ? [elegido] : []} onElegir={onElegir} lectura={{ ...lectura, hay: Boolean(lectura.datos) }} />;
}

export function SelectorEtiquetas({ elegidas, onElegir }: { elegidas: Opcion[]; onElegir(etiqueta: Opcion): void }) {
  const { q, setQ, items, hayMas, lectura } = useBusqueda<Etiqueta>("etiquetas");
  // Lo elegido queda arriba aunque la búsqueda ya no lo traiga.
  const opciones = q.trim() ? [...elegidas.filter((e) => !items.some((i) => i.id === e.id)), ...items] : [...elegidas, ...items.filter((i) => !elegidas.some((e) => e.id === i.id))];
  return <ListaElegible que="etiquetas" q={q} onBuscar={setQ} opciones={opciones} elegidas={elegidas.map((e) => e.id)} onElegir={onElegir} lectura={lectura} hayMas={hayMas} />;
}

export function SelectorResultado({ elegido, onElegir }: { elegido: string | null; onElegir(resultado: Opcion): void }) {
  const { q, setQ, items, hayMas, lectura } = useBusqueda<ResultadoCierre>("resultados", { activos: "true" });
  return <ListaElegible que="resultados" q={q} onBuscar={setQ} opciones={items} elegidas={elegido ? [elegido] : []} onElegir={onElegir} lectura={lectura} hayMas={hayMas} />;
}
