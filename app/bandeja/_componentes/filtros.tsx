"use client";

import { ChevronDown, ListFilter, X } from "lucide-react";
import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode, type WheelEvent } from "react";
import { Button, Hoja, Input, Label, Switch } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import type { CanalBandeja, Equipo, EstadoConversacion, FiltrosBandeja, Paginado, Persona } from "@/lib/bandeja/tipos";
import { Pulsador, SelectorEquipo, SelectorEtiquetas, SelectorPersona, useLectura, type Opcion } from "./selectores";

const ESTADOS: Record<EstadoConversacion, string> = { ABIERTA: "Abierta", BOT: "Con el bot", HUMANO: "En atención", CERRADA: "Cerrada" };
const VENTANAS = { abierta: "Abierta", por_vencer: "Por vencer", cerrada: "Cerrada" } as const;
const SLAS = { por_vencer: "Por vencer", vencido: "Atrasada" } as const;
const BOOLEANOS = {
  sin_responder: ["Sin responder", "Ya respondidas"],
  con_carrito: ["Con carrito", "Sin carrito"],
  con_descuento_pendiente: ["Con descuento pendiente", "Sin descuento pendiente"],
} as const;

/** Los de todos los días, a un clic. Cortos: entran en una columna angosta. */
const RAPIDOS = [
  { nombre: "Sin responder", campo: "sin_responder", valor: true },
  { nombre: "Vence pronto", campo: "ventana", valor: "por_vencer" },
  { nombre: "Atrasadas", campo: "sla", valor: "vencido" },
  { nombre: "Con carrito", campo: "con_carrito", valor: true },
] as const;

const sinCampo = (f: FiltrosBandeja, campo: keyof FiltrosBandeja): FiltrosBandeja => {
  const copia = { ...f };
  delete copia[campo];
  return copia;
};
/** Pone el filtro, o lo quita si el valor es `undefined` o una lista vacía. */
const con = <C extends keyof FiltrosBandeja>(f: FiltrosBandeja, campo: C, valor: FiltrosBandeja[C] | undefined): FiltrosBandeja =>
  valor === undefined || valor === "" || (Array.isArray(valor) && !valor.length) ? sinCampo(f, campo) : { ...f, [campo]: valor };
const alternar = <C extends keyof FiltrosBandeja>(f: FiltrosBandeja, campo: C, valor: FiltrosBandeja[C]) => con(f, campo, f[campo] === valor ? undefined : valor);

const dia = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export type Nombres = { de(id: string): string | undefined; recordar(pares: Opcion[]): void };

/** Recorre las páginas hasta dar con los ids que faltan. */
async function buscarEnPaginas<T>(ruta: string, ids: string[], aOpcion: (item: T) => Opcion): Promise<Opcion[]> {
  const faltan = new Set(ids);
  const halladas: Opcion[] = [];
  for (let pagina = 1; pagina <= 10 && faltan.size; pagina++) {
    const r = await pedir<Paginado<T>>(ruta, { consulta: new URLSearchParams({ pagina: String(pagina), tamanio: "100" }) });
    for (const o of r.items.map(aOpcion)) if (faltan.delete(o.id)) halladas.push(o);
    if (pagina * 100 >= r.total) break;
  }
  return halladas;
}

/** El nombre de lo que la URL solo trae como id (al entrar por un enlace o una vista). Con varios juegos de filtros se lee una sola vez. */
export function useNombres(filtros: FiltrosBandeja | FiltrosBandeja[]): Nombres {
  const todos = Array.isArray(filtros) ? filtros : [filtros];
  const [nombres, setNombres] = useState<ReadonlyMap<string, string>>(new Map());
  const recordar = useCallback((pares: Opcion[]) => setNombres((n) => new Map([...n, ...pares.map((p) => [p.id, p.nombre] as const)])), []);
  const falta = (ids: (string | undefined)[]) => ids.filter((id): id is string => Boolean(id) && !nombres.has(id!)).join();
  const persona = falta(todos.map((f) => (f.asignado === "yo" || f.asignado === "nadie" ? undefined : f.asignado)));
  const equipo = falta(todos.map((f) => f.equipo_id));
  const canal = falta(todos.map((f) => f.canal_id));
  const etiquetas = falta(todos.flatMap((f) => f.etiqueta_ids ?? []));
  useEffect(() => {
    // Sin el nombre la pastilla se ve igual, con un texto genérico.
    const leer = (p: Promise<Opcion[]>) => void p.then(recordar, () => undefined);
    if (persona) leer(buscarEnPaginas<Persona>("personas", persona.split(","), (p) => ({ id: p.usuario_id, nombre: p.nombre })));
    if (etiquetas) leer(buscarEnPaginas<Opcion>("etiquetas", etiquetas.split(","), (e) => e));
    if (equipo) leer(pedir<Equipo[]>("equipos"));
    if (canal) leer(pedir<CanalBandeja[]>("canales"));
  }, [persona, equipo, canal, etiquetas, recordar]);
  return { de: (id) => nombres.get(id), recordar };
}

export type FiltroActivo = { texto: string; sin: FiltrosBandeja; rapido: boolean };

/** Cada filtro puesto, en palabras y con cómo quedan los demás al quitarlo. La búsqueda se ve en su caja. */
export function describir(f: FiltrosBandeja, nombres: Nombres): FiltroActivo[] {
  const lista: FiltroActivo[] = [];
  const agregar = (campo: keyof FiltrosBandeja, texto: string, sin = sinCampo(f, campo)) =>
    lista.push({ texto, sin, rapido: RAPIDOS.some((r) => r.campo === campo && r.valor === f[campo]) });
  if (f.estado) agregar("estado", `Estado: ${f.estado.map((e) => ESTADOS[e]).join(", ")}`);
  if (f.asignado) agregar("asignado", `Asignado: ${f.asignado === "yo" ? "a mí" : f.asignado === "nadie" ? "sin asignar" : (nombres.de(f.asignado) ?? "otra persona")}`);
  if (f.equipo_id) agregar("equipo_id", `Equipo: ${nombres.de(f.equipo_id) ?? "elegido"}`);
  if (f.canal_id) agregar("canal_id", `Canal: ${nombres.de(f.canal_id) ?? "elegido"}`);
  for (const id of f.etiqueta_ids ?? []) agregar("etiqueta_ids", `Etiqueta: ${nombres.de(id) ?? "elegida"}`, con(f, "etiqueta_ids", f.etiqueta_ids!.filter((x) => x !== id)));
  for (const campo of Object.keys(BOOLEANOS) as (keyof typeof BOOLEANOS)[]) {
    if (f[campo] !== undefined) agregar(campo, BOOLEANOS[campo][f[campo] ? 0 : 1]);
  }
  if (f.ventana) agregar("ventana", `Ventana: ${VENTANAS[f.ventana].toLowerCase()}`);
  if (f.sla) agregar("sla", `Respuesta: ${SLAS[f.sla].toLowerCase()}`);
  if (f.desde) agregar("desde", `Desde ${dia(f.desde)}`);
  if (f.hasta) agregar("hasta", `Hasta ${dia(f.hasta)}`);
  return lista;
}

/** Izquierda y derecha entre los botones de la línea (con Tab también se llega: el navegador desliza hasta el enfocado). */
function conFlechas(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const botones = [...e.currentTarget.querySelectorAll("button")];
  const siguiente = botones[botones.indexOf(e.target as HTMLButtonElement) + (e.key === "ArrowRight" ? 1 : -1)];
  if (!siguiente) return;
  e.preventDefault();
  siguiente.focus();
}

/** Una sola línea que se desliza, para que entren más conversaciones. La rueda del ratón también la mueve. */
function Linea({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={nombre}
      onKeyDown={conFlechas}
      // Con Tab o flechas el enfocado queda entero a la vista (uno que apenas asoma no se desliza solo).
      onFocus={(e) => e.target.scrollIntoView?.({ block: "nearest", inline: "nearest" })}
      onWheel={(e: WheelEvent<HTMLDivElement>) => (e.currentTarget.scrollLeft += e.deltaY)}
      // El margen interior deja ver el contorno del foco, que el desplazamiento recortaría.
      className="flex scroll-px-3 items-center gap-1 overflow-x-auto px-3 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

type ActivosProps = {
  filtros: FiltrosBandeja;
  nombres: Nombres;
  onCambio(filtros: FiltrosBandeja): void;
  /** La vista aplicada, si hay. */
  vista?: string;
  onSoltarVista(): void;
  onLimpiar(): void;
};

/** Debajo de la búsqueda: los filtros rápidos y, como pastillas, todo lo demás que está puesto. */
export function FiltrosActivos({ filtros, nombres, onCambio, vista, onSoltarVista, onLimpiar }: ActivosProps) {
  const pastillas = describir(filtros, nombres).filter((a) => !a.rapido);
  return (
    <div className="flex shrink-0 flex-col gap-0.5 border-b border-line py-1.5">
      <Linea nombre="Filtros rápidos">
        {RAPIDOS.map(({ nombre, campo, valor }) => (
          <Pulsador key={campo} apretado={filtros[campo] === valor} onClick={() => onCambio(alternar(filtros, campo, valor))} className="gap-0.5 px-2 text-[11px]">
            {nombre}
            {filtros[campo] === valor && <X aria-hidden className="size-3" />}
          </Pulsador>
        ))}
      </Linea>
      {(pastillas.length > 0 || vista) && (
        <Linea nombre="Filtros activos">
          {vista && <Pastilla texto={`Vista: ${vista}`} onQuitar={onSoltarVista} />}
          {pastillas.map((p) => (
            <Pastilla key={p.texto} texto={p.texto} onQuitar={() => onCambio(p.sin)} />
          ))}
          <button type="button" onClick={onLimpiar} className="shrink-0 rounded px-1 text-[11px] whitespace-nowrap font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/40">
            Limpiar todo
          </button>
        </Linea>
      )}
    </div>
  );
}

function Pastilla({ texto, onQuitar }: { texto: string; onQuitar(): void }) {
  return (
    <span className="inline-flex max-w-56 shrink-0 items-center gap-0.5 rounded-full bg-muted py-0.5 pr-0.5 pl-2 text-[11px] font-medium">
      <span className="truncate">{texto}</span>
      <button
        type="button"
        aria-label={`Quitar filtro ${texto}`}
        onClick={onQuitar}
        className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/40 pointer-coarse:size-7"
      >
        <X aria-hidden className="size-3" />
      </button>
    </span>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={titulo} className="flex flex-col gap-1.5">
      <p aria-hidden className="text-xs font-semibold text-muted-foreground">
        {titulo}
      </p>
      {children}
    </div>
  );
}

const Fichas = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap gap-1.5">{children}</div>;

/** Una sección con buscador que se abre cuando hace falta, para que el panel no sea una pared de listas. */
function Plegable({ etiqueta, resumen, children }: { etiqueta: string; resumen?: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" aria-label={etiqueta} aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="justify-between">
        <span className="truncate font-normal">{resumen ?? etiqueta}</span>
        <ChevronDown aria-hidden className={abierto ? "rotate-180" : undefined} />
      </Button>
      {abierto && children}
    </>
  );
}

/** La fecha se escribe de a partes: se aplica cuando está completa. */
function Fecha({ etiqueta, valor, onCambio }: { etiqueta: string; valor: string; onCambio(v: string | undefined): void }) {
  const [texto, setTexto] = useState(valor);
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) {
    setVisto(valor);
    setTexto(valor);
  }
  return (
    <Label variante="opcion" className="flex min-w-0 flex-1 flex-col items-stretch gap-1">
      {etiqueta}
      <Input
        type="date"
        value={texto}
        onChange={(e) => {
          const v = e.target.value;
          setTexto(v);
          if (!v) onCambio(undefined);
          else if (v >= "1970") onCambio(v);
        }}
      />
    </Label>
  );
}

function Canales({ elegido, onElegir }: { elegido?: string; onElegir(canal: Opcion): void }) {
  const lectura = useLectura<CanalBandeja[]>("canales", (signal) => pedir("canales", { signal }));
  if (lectura.error) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={lectura.reintentar}>
        No pudimos leer los canales. Reintentar
      </Button>
    );
  }
  return (
    <Fichas>
      {lectura.datos?.map((c) => (
        <Pulsador key={c.id} apretado={elegido === c.id} onClick={() => onElegir(c)}>
          {c.nombre}
        </Pulsador>
      ))}
      {lectura.datos && !lectura.datos.length && <p className="text-sm text-muted-foreground">Todavía no hay canales.</p>}
    </Fichas>
  );
}

type PanelProps = { filtros: FiltrosBandeja; nombres: Nombres; onCambio(filtros: FiltrosBandeja): void; onLimpiar(): void };

/** El botón «Filtros» y su cajón. Todo se aplica al tocarlo: la lista responde detrás. */
export function PanelFiltros({ filtros, nombres, onCambio, onLimpiar }: PanelProps) {
  const [abierto, setAbierto] = useState(false);
  const cuantos = describir(filtros, nombres).length;
  const estado = filtros.estado ?? [];
  const persona = filtros.asignado && filtros.asignado !== "yo" && filtros.asignado !== "nadie" ? filtros.asignado : null;
  const etiquetas = (filtros.etiqueta_ids ?? []).map((id) => ({ id, nombre: nombres.de(id) ?? "Etiqueta elegida" }));
  /** Elegir guarda el nombre (para la pastilla) y pone o quita el filtro. */
  const elegir = (campo: "asignado" | "equipo_id" | "canal_id") => (o: Opcion) => {
    nombres.recordar([o]);
    onCambio(alternar(filtros, campo, o.id));
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={cuantos ? `Filtros (${cuantos} ${cuantos === 1 ? "activo" : "activos"})` : "Filtros"}
        onClick={() => setAbierto(true)}
        className={cuantos ? "text-primary" : "text-muted-foreground"}
      >
        <ListFilter aria-hidden />
        {cuantos > 0 && <span className="text-xs font-semibold tabular-nums">{cuantos}</span>}
      </Button>
      <Hoja abierta={abierto} onCambio={setAbierto} titulo="Filtros">
        <div className="flex flex-col gap-4">
          <Grupo titulo="Estado">
            <Fichas>
              {(Object.keys(ESTADOS) as EstadoConversacion[]).map((e) => (
                <Pulsador key={e} apretado={estado.includes(e)} onClick={() => onCambio(con(filtros, "estado", estado.includes(e) ? estado.filter((x) => x !== e) : [...estado, e]))}>
                  {ESTADOS[e]}
                </Pulsador>
              ))}
            </Fichas>
          </Grupo>
          <Grupo titulo="Asignado">
            <Fichas>
              <Pulsador apretado={filtros.asignado === "yo"} onClick={() => onCambio(alternar(filtros, "asignado", "yo"))}>
                A mí
              </Pulsador>
              <Pulsador apretado={filtros.asignado === "nadie"} onClick={() => onCambio(alternar(filtros, "asignado", "nadie"))}>
                Sin asignar
              </Pulsador>
            </Fichas>
            <Plegable etiqueta="Elegir persona" resumen={persona ? nombres.de(persona) : undefined}>
              <SelectorPersona elegida={persona} onElegir={elegir("asignado")} />
            </Plegable>
          </Grupo>
          <Grupo titulo="Equipo">
            <Plegable etiqueta="Elegir equipo" resumen={filtros.equipo_id ? nombres.de(filtros.equipo_id) : undefined}>
              <SelectorEquipo elegido={filtros.equipo_id ?? null} onElegir={elegir("equipo_id")} />
            </Plegable>
          </Grupo>
          <Grupo titulo="Canal">
            <Canales elegido={filtros.canal_id} onElegir={elegir("canal_id")} />
          </Grupo>
          <Grupo titulo="Etiquetas">
            <Plegable etiqueta="Elegir etiquetas" resumen={etiquetas.length ? etiquetas.map((e) => e.nombre).join(", ") : undefined}>
              <SelectorEtiquetas
                elegidas={etiquetas}
                onElegir={(e) => {
                  nombres.recordar([e]);
                  const ids = filtros.etiqueta_ids ?? [];
                  onCambio(con(filtros, "etiqueta_ids", ids.includes(e.id) ? ids.filter((x) => x !== e.id) : [...ids, e.id]));
                }}
              />
            </Plegable>
          </Grupo>
          <div className="flex flex-col gap-3">
            {(Object.keys(BOOLEANOS) as (keyof typeof BOOLEANOS)[]).map((campo) => (
              <Label key={campo} variante="opcion" className="flex items-center justify-between gap-3">
                {BOOLEANOS[campo][0]}
                <Switch checked={filtros[campo] === true} onCheckedChange={(v) => onCambio(con(filtros, campo, v || undefined))} />
              </Label>
            ))}
          </div>
          <Grupo titulo="Ventana de 24 h">
            <Fichas>
              {(Object.keys(VENTANAS) as (keyof typeof VENTANAS)[]).map((v) => (
                <Pulsador key={v} apretado={filtros.ventana === v} onClick={() => onCambio(alternar(filtros, "ventana", v))}>
                  {VENTANAS[v]}
                </Pulsador>
              ))}
            </Fichas>
          </Grupo>
          <Grupo titulo="Tiempo de respuesta">
            <Fichas>
              {(Object.keys(SLAS) as (keyof typeof SLAS)[]).map((v) => (
                <Pulsador key={v} apretado={filtros.sla === v} onClick={() => onCambio(alternar(filtros, "sla", v))}>
                  {SLAS[v]}
                </Pulsador>
              ))}
            </Fichas>
          </Grupo>
          <Grupo titulo="Último mensaje">
            <div className="flex gap-2">
              <Fecha etiqueta="Desde" valor={filtros.desde?.slice(0, 10) ?? ""} onCambio={(v) => onCambio(con(filtros, "desde", v))} />
              <Fecha etiqueta="Hasta" valor={filtros.hasta?.slice(0, 10) ?? ""} onCambio={(v) => onCambio(con(filtros, "hasta", v))} />
            </div>
          </Grupo>
          <div className="flex justify-between gap-2 border-t border-line pt-3">
            <Button type="button" variant="ghost" size="sm" disabled={!cuantos} onClick={onLimpiar}>
              Limpiar filtros
            </Button>
            <Button type="button" size="sm" onClick={() => setAbierto(false)}>
              Listo
            </Button>
          </div>
        </div>
      </Hoja>
    </>
  );
}
