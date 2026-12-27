"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "./button";
import { cn } from "./cn";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "./dialog";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { Input } from "./input";
import { Tecla } from "./Tecla";
import { useDevolverFoco } from "./useDevolverFoco";

export type Comando = { id: string; titulo: string; grupo: string; atajo?: string; icono?: ReactNode; ejecutar(): void };

interface Props {
  abierta: boolean;
  onCambio: (abierta: boolean) => void;
  /** Los fijos: se filtran acá, con lo que se escribe. */
  comandos: Comando[];
  /** Búsqueda remota, desde 2 letras. Sus resultados se muestran tal cual llegan. */
  onBuscar: (q: string) => Promise<Comando[]>;
}

const DEMORA_MS = 200;
const MINIMO_REMOTO = 2;

const plano = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function filtrar(comandos: Comando[], q: string) {
  const palabras = plano(q).split(/\s+/).filter(Boolean);
  return comandos.filter((c) => {
    const texto = plano(`${c.titulo} ${c.grupo}`);
    return palabras.every((p) => texto.includes(p));
  });
}

function agrupar(comandos: Comando[]) {
  const grupos = new Map<string, Comando[]>();
  for (const c of comandos) grupos.set(c.grupo, [...(grupos.get(c.grupo) ?? []), c]);
  return [...grupos];
}

/** Quita ids repetidos (y los que ya están en `vistos`): son la clave de cada opción. */
function sinRepetir(comandos: Comando[], vistos: Set<string>) {
  return comandos.filter((c) => !vistos.has(c.id) && !!vistos.add(c.id));
}

/**
 * Elegir con Enter devuelve el foco al botón que abrió la paleta: si la tecla sigue apretada, su repetición lo
 * «clickearía» y la reabriría. Se anulan las repeticiones hasta que se suelte.
 */
function frenarEnterMantenido() {
  const frenar = (e: globalThis.KeyboardEvent) => {
    if (e.key === "Enter" && e.repeat) e.preventDefault();
  };
  const soltar = (e?: Event) => {
    if (e instanceof globalThis.KeyboardEvent && e.key !== "Enter") return;
    window.removeEventListener("keydown", frenar, true);
    window.removeEventListener("keyup", soltar, true);
    window.removeEventListener("blur", soltar);
  };
  window.addEventListener("keydown", frenar, true);
  window.addEventListener("keyup", soltar, true);
  window.addEventListener("blur", soltar);
}

/** Resultados remotos de UNA consulta: los de otra (una respuesta vieja) nunca se muestran. */
function useBusqueda(q: string, onBuscar: Props["onBuscar"]) {
  const [intento, setIntento] = useState(0);
  const [respuesta, setRespuesta] = useState<{ clave: string; items: Comando[]; error: boolean } | null>(null);
  const buscar = useRef(onBuscar);
  useEffect(() => {
    buscar.current = onBuscar;
  });

  const activa = q.length >= MINIMO_REMOTO;
  const clave = `${intento}:${q}`;

  useEffect(() => {
    if (!activa) return;
    let vigente = true;
    const id = setTimeout(() => {
      new Promise<Comando[]>((ok) => ok(buscar.current(q))).then(
        (items) => vigente && setRespuesta({ clave, items, error: false }),
        () => vigente && setRespuesta({ clave, items: [], error: true })
      );
    }, DEMORA_MS);
    return () => {
      vigente = false;
      clearTimeout(id);
    };
  }, [activa, clave, q]);

  const actual = activa && respuesta?.clave === clave ? respuesta : null;
  return {
    items: actual?.items ?? [],
    buscando: activa && !actual,
    error: actual?.error ?? false,
    reintentar: () => setIntento((n) => n + 1),
  };
}

/** Lo de adentro se desmonta al cerrar: cada apertura arranca de cero. */
function Buscador({ comandos, onBuscar, onElegir }: Pick<Props, "comandos" | "onBuscar"> & { onElegir: (c: Comando) => void }) {
  const [texto, setTexto] = useState("");
  const [elegido, setElegido] = useState<string | null>(null);
  const caja = useRef<HTMLInputElement>(null);
  const base = useId();
  const idLista = `${base}-lista`;
  const idOpcion = (i: number) => `${base}-opcion-${i}`;

  const q = texto.trim();
  const { items, buscando, error, reintentar } = useBusqueda(q, onBuscar);
  const fijos = filtrar(comandos, q);
  const grupos = agrupar(sinRepetir([...fijos, ...items], new Set()));
  const orden = grupos.flatMap(([, lista]) => lista);
  const activo = Math.max(0, orden.findIndex((c) => c.id === elegido));
  const idActivo = orden.length ? idOpcion(activo) : undefined;
  const sinResultados = !orden.length && !buscando && !error;

  useEffect(() => {
    if (idActivo) document.getElementById(idActivo)?.scrollIntoView({ block: "nearest" });
  }, [idActivo]);

  function alTeclear(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.repeat || !orden.length) return;
      frenarEnterMantenido();
      onElegir(orden[activo]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const paso = e.key === "ArrowDown" ? 1 : -1;
      if (orden.length) setElegido(orden[(activo + paso + orden.length) % orden.length].id);
    }
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-line py-2 pr-2 pl-4">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <Input
          ref={caja}
          role="combobox"
          aria-label="Buscar o ejecutar un comando"
          aria-expanded
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={idActivo}
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar o ejecutar un comando…"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setElegido(null);
          }}
          onKeyDown={alTeclear}
          // 16 px en pantallas chicas: con menos, el celular hace zoom al enfocar.
          className="border-transparent bg-transparent px-1 text-base focus-visible:border-transparent focus-visible:ring-primary/40 sm:text-sm"
        />
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar">
            <XIcon aria-hidden />
          </Button>
        </DialogClose>
      </div>

      {/* Alto fijo: la caja no salta mientras se filtra o llegan resultados. Táctil: `dvh` no descuenta el teclado. */}
      <div className="h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain p-2 pointer-coarse:h-[min(22rem,40dvh)]">
        <div role="listbox" id={idLista} aria-label="Resultados">
          {grupos.map(([grupo, lista], g) => (
            <div key={grupo} role="group" aria-labelledby={`${base}-grupo-${g}`}>
              <div
                role="presentation"
                id={`${base}-grupo-${g}`}
                className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground"
              >
                {grupo}
              </div>
              {lista.map((c) => {
                const i = orden.indexOf(c);
                return (
                  <div
                    key={c.id}
                    id={idOpcion(i)}
                    role="option"
                    aria-selected={i === activo}
                    // El foco se queda en la caja.
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setElegido(c.id)}
                    onClick={() => onElegir(c)}
                    className={cn(
                      "flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md border-l-2 border-transparent px-2 py-1.5 text-sm text-ink pointer-coarse:min-h-11",
                      i === activo && "border-primary bg-accent text-accent-foreground"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {c.icono}
                      <span className="min-w-0 truncate">{c.titulo}</span>
                    </span>
                    {c.atajo && <Tecla className="shrink-0 pointer-coarse:hidden">{c.atajo}</Tecla>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <p role="status" className={cn(buscando ? "animate-pulse px-2 py-3 text-sm text-muted-foreground" : "sr-only")}>
          {buscando
            ? "Buscando…"
            : sinResultados
              ? "Sin resultados"
              : orden.length === 1
                ? "1 resultado"
                : orden.length
                  ? `${orden.length} resultados`
                  : null /* con error y nada que listar, habla la alerta */}
        </p>
        {sinResultados && (
          // Ya lo anunció el estado de arriba.
          <div aria-hidden>
            <EmptyState titulo="Sin resultados" descripcion="Probá con otras palabras." className="py-8" />
          </div>
        )}
        {error && (
          <ErrorState
            error={null}
            titulo="No se pudo buscar"
            onReintentar={() => {
              reintentar();
              caja.current?.focus(); // el botón desaparece: el foco no se puede quedar en él
            }}
            className="gap-2 py-4"
          />
        )}
      </div>

      <p aria-hidden className="flex shrink-0 gap-4 border-t border-line px-4 py-2 text-xs text-muted-foreground pointer-coarse:hidden">
        <span className="flex items-center gap-1">
          <Tecla>↑</Tecla>
          <Tecla>↓</Tecla> moverse
        </span>
        <span className="flex items-center gap-1">
          <Tecla>Enter</Tecla> elegir
        </span>
        <span className="flex items-center gap-1">
          <Tecla>Esc</Tecla> cerrar
        </span>
      </p>
    </>
  );
}

/** Paleta de comandos (la que se abre con Ctrl K): quien la usa decide el atajo y qué comandos ofrece. */
export function PaletaComandos({ abierta, onCambio, comandos, onBuscar }: Props) {
  const devolverFoco = useDevolverFoco(abierta);
  // El comando corre ya cerrada la paleta y devuelto el foco: así puede mover el foco o abrir otro diálogo.
  // Si el cierre no llega a completarse (se reabre) o es otro (Escape, «Cerrar»), lo elegido se descarta.
  const pendiente = useRef<Comando | null>(null);
  useLayoutEffect(() => {
    if (abierta) pendiente.current = null;
  }, [abierta]);
  return (
    <Dialog
      open={abierta}
      onOpenChange={(a) => {
        pendiente.current = null;
        onCambio(a);
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={(e) => {
          devolverFoco(e);
          const comando = pendiente.current;
          pendiente.current = null;
          comando?.ejecutar();
        }}
        className="top-2 flex max-h-[calc(100dvh-1rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 text-ink sm:top-[12dvh] sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Paleta de comandos</DialogTitle>
        <Buscador
          comandos={comandos}
          onBuscar={onBuscar}
          onElegir={(c) => {
            pendiente.current = c;
            onCambio(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
