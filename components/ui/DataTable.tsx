"use client"

import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { getCoreRowModel, useReactTable, type ColumnDef, type VisibilityState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3 } from "lucide-react";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from "./dropdown-menu";
import { cn } from "./cn";
import { ErrorState } from "./ErrorState";
import { EsqueletoTabla } from "./EsqueletoVariantes";
import { useMostrarCarga } from "./useMostrarCarga";

export interface Columna<T> {
  id: string;
  encabezado: ReactNode;
  celda: (fila: T) => ReactNode;
  /**
   * 1 = siempre visible; 2 = se oculta con contenedores de menos de 640 px;
   * 3 = se oculta con menos de 900 px. Todas siguen disponibles en "Columnas".
   */
  prioridad?: 1 | 2 | 3;
  /** Montos y cantidades a la derecha (con dígitos tabulares). */
  alinear?: "izquierda" | "derecha" | "centro";
  /** false = siempre visible y fuera del menú "Columnas" (ej. acciones). */
  ocultable?: boolean;
  /** Queda pegada a la derecha al scrollear la tabla de costado (ej. acciones: siempre a mano). */
  fija?: boolean;
  /** Clave con que la API ordena por esta columna (con `orden` en la tabla, el encabezado ordena). */
  orden?: string;
}

export type DireccionOrden = "asc" | "desc";

/** Orden del lado del servidor: la tabla solo muestra y pide el cambio. */
export interface OrdenTabla {
  por: string;
  direccion: DireccionOrden;
  alCambiar: (por: string, direccion: DireccionOrden) => void;
}

export interface SeleccionTabla<T> {
  ids: string[];
  alCambiar: (ids: string[]) => void;
  /** Si no se indica, todas las filas se pueden seleccionar. */
  esSeleccionable?: (fila: T) => boolean;
  /** Nombre accesible de la casilla de cada fila (ej. "Seleccionar 001-001-0000123"). */
  etiquetaFila: (fila: T) => string;
  etiquetaTodas: string;
}

interface Props<T> {
  /** Nombre accesible de la tabla. */
  etiqueta: string;
  columnas: Columna<T>[];
  /** undefined mientras no hay datos todavía. */
  datos: T[] | undefined;
  getFilaId: (fila: T) => string;
  cargando?: boolean;
  error?: unknown;
  onReintentar?: () => void;
  /** Título y descripción del error de carga (por defecto, los genéricos de `ErrorState`). */
  errorTitulo?: ReactNode;
  errorDescripcion?: ReactNode;
  /** Qué mostrar si no hay filas (normalmente un <EmptyState>). */
  vacio: ReactNode;
  onFilaClick?: (fila: T) => void;
  /** Clase extra de una fila (ej. atenuar las inactivas). */
  claseFila?: (fila: T) => string | undefined;
  paginacion?: { pagina: number; totalPaginas: number; onCambiar: (pagina: number) => void; /** Con él, Anterior/Siguiente son enlaces reales (andan sin JavaScript). */ href?: (pagina: number) => string };
  /**
   * Contenido de la barra superior de la tabla, normalmente <FilterBar plana>.
   * Los filtros van acá (no en una tarjeta aparte) para ganar altura en notebooks.
   */
  barra?: ReactNode;
  /** Filas del esqueleto (por defecto, las del tamaño de página habitual). */
  filasEsqueleto?: number;
  /** Selección de filas (casillas). */
  seleccion?: SeleccionTabla<T>;
  /**
   * Columnas elegidas por el usuario (controlado, para guardarlas). Sin esto, la
   * tabla maneja la elección internamente y no la recuerda.
   */
  visibles?: string[];
  alAlternarColumna?: (id: string) => void;
  /** Total de registros de la consulta (todas las páginas). Por defecto, las filas de la página. */
  total?: number;
  filasPorPagina?: { valor: number; opciones: number[]; alCambiar: (n: number) => void };
  /** Orden por columna (las columnas con `orden`). Misma columna: invierte; otra: ascendente. */
  orden?: OrdenTabla;
  /**
   * false = sin el menú "Columnas" (tablas cortas, de pocas columnas, dentro de un detalle).
   * Sin menú y sin `barra` no hay barra superior.
   */
  menuColumnas?: boolean;
  className?: string;
}

const ID_SELECCION = "__seleccion";

/**
 * Dibuja el contenido de una celda. Su identidad es fija, así que React conserva el estado de lo que haya
 * adentro (menús abiertos, foco de un input) aunque el padre vuelva a crear `columnas` en cada render. Un hook
 * dentro de `celda` queda en esta instancia, no en la tabla.
 */
function Dibujo({ render }: { render: () => ReactNode }) {
  return <>{render()}</>;
}

// Clases literales: Tailwind solo genera las que ve escritas.
const OCULTA_POR_PRIORIDAD = { 1: "", 2: "@max-[640px]:hidden", 3: "@max-[900px]:hidden" } as const;
const ALINEAR = { izquierda: "text-left", derecha: "text-right tabular-nums", centro: "text-center" } as const;

/**
 * Tabla estándar de listados: densa (≥ 8 filas visibles a 1093×614), con
 * prioridades de columna por ancho del contenedor, modo tarjeta en pantallas
 * angostas y los tres estados (carga, error, vacío). El scroll horizontal
 * queda dentro de la tarjeta, nunca en la página.
 */
export function DataTable<T>({
  etiqueta,
  columnas,
  datos,
  getFilaId,
  cargando = false,
  error,
  onReintentar,
  errorTitulo,
  errorDescripcion,
  vacio,
  onFilaClick,
  claseFila: claseExtra,
  paginacion,
  barra,
  filasEsqueleto = 8,
  seleccion,
  visibles: visiblesControladas,
  alAlternarColumna,
  total,
  filasPorPagina,
  orden,
  menuColumnas = true,
  className,
}: Props<T>) {
  // Visibilidad elegida por el usuario (modo interno): sin entrada = automática (según prioridad).
  const [elegidasInternas, setElegidas] = useState<VisibilityState>({});
  const controlado = visiblesControladas !== undefined;
  const elegidas: VisibilityState = controlado ? Object.fromEntries(columnas.map((c) => [c.id, c.ocultable === false || visiblesControladas.includes(c.id)])) : elegidasInternas;
  const alternar = (id: string, v: boolean) => (controlado ? alAlternarColumna?.(id) : setElegidas((s) => ({ ...s, [id]: v })));
  const mostrarCarga = useMostrarCarga(cargando);

  const seleccionables = useMemo(() => (datos ?? []).filter((f) => !seleccion?.esSeleccionable || seleccion.esSeleccionable(f)).map(getFilaId), [datos, seleccion, getFilaId]);
  // Con miles de ids elegidos, `includes` por fila es lento: un Set se arma una vez por cambio de selección.
  const idsElegidos = useMemo(() => new Set(seleccion?.ids), [seleccion?.ids]);
  const marcadas = seleccionables.filter((id) => idsElegidos.has(id));
  const estadoTodas: boolean | "indeterminate" = marcadas.length === 0 ? false : marcadas.length === seleccionables.length ? true : "indeterminate";

  // TanStack solo necesita saber qué columnas hay (orden y visibilidad). El contenido NO va en `header`/`cell`:
  // `flexRender` trata cada función como un componente, y como `columnas`/`getFilaId` suelen llegar en línea
  // (nuevos en cada render del padre) remontaba todas las celdas, cerrando menús y quitando el foco al escribir.
  // Por eso `defs` depende solo de los ids y el contenido se dibuja con `Dibujo`, de identidad fija.
  const idsColumnas = columnas.map((c) => c.id).join("\0");
  const hayCasilla = !!seleccion;
  const defs = useMemo<ColumnDef<T>[]>(() => [...(hayCasilla ? [{ id: ID_SELECCION }] : []), ...idsColumnas.split("\0").filter(Boolean).map((id) => ({ id }))], [idsColumnas, hayCasilla]);

  const encabezado = (c: Columna<T>) => {
    if (!orden || !c.orden) return c.encabezado;
    const clave = c.orden;
    const activa = orden.por === clave;
    const Icono = !activa ? ArrowUpDown : orden.direccion === "asc" ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => orden.alCambiar(clave, activa && orden.direccion === "asc" ? "desc" : "asc")}
        className="inline-flex items-center gap-1 uppercase tracking-[inherit] hover:text-ink focus-visible:text-ink focus-visible:outline-none"
      >
        {c.encabezado}
        <Icono aria-hidden className={cn("size-3", !activa && "opacity-40")} />
      </button>
    );
  };
  const encabezadoCasilla = () =>
    seleccion && (
      <Checkbox
        aria-label={seleccion.etiquetaTodas}
        checked={estadoTodas}
        disabled={seleccionables.length === 0}
        onCheckedChange={() =>
          seleccion.alCambiar(estadoTodas === true ? seleccion.ids.filter((id) => !seleccionables.includes(id)) : [...new Set([...seleccion.ids, ...seleccionables])])
        }
      />
    );
  const celdaCasilla = (fila: T) => {
    if (!seleccion) return null;
    const id = getFilaId(fila);
    const habilitada = !seleccion.esSeleccionable || seleccion.esSeleccionable(fila);
    return (
      // La casilla no abre la fila.
      <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="inline-flex">
        <Checkbox
          aria-label={seleccion.etiquetaFila(fila)}
          checked={idsElegidos.has(id)}
          disabled={!habilitada}
          onCheckedChange={(v) => seleccion.alCambiar(v === true ? [...seleccion.ids, id] : seleccion.ids.filter((x) => x !== id))}
        />
      </span>
    );
  };
  // TanStack Table 8 no es compatible con React Compiler (devuelve funciones no memoizables); se revisa con la v9.
  // eslint-disable-next-line react-hooks/incompatible-library
  const tabla = useReactTable({
    data: datos ?? [],
    columns: defs,
    getRowId: (f) => getFilaId(f),
    getCoreRowModel: getCoreRowModel(),
    state: { columnVisibility: elegidas },
    onColumnVisibilityChange: setElegidas,
  });
  const porId = useMemo(() => new Map(columnas.map((c) => [c.id, c])), [columnas]);
  const visibles = columnas.filter((c) => elegidas[c.id] !== false);

  // Si el usuario la pidió explícitamente (modo interno), la columna no se oculta por ancho.
  const clasesColumna = (id: string) => {
    if (id === ID_SELECCION) return "w-10";
    const c = porId.get(id);
    const forzada = !controlado && elegidasInternas[id] === true;
    return cn(!forzada && OCULTA_POR_PRIORIDAD[c?.prioridad ?? 1], ALINEAR[c?.alinear ?? "izquierda"], c?.fija && "sticky right-0 z-[1] border-l border-line bg-surface");
  };
  const ariaOrden = (id: string) => {
    const clave = porId.get(id)?.orden;
    if (!orden || !clave) return undefined;
    return orden.por === clave ? (orden.direccion === "asc" ? "ascending" : "descending") : "none";
  };
  // La celda fija tapa lo que pasa por debajo: copia el fondo de la fila (hover, foco, seleccionada).
  const fondoFija = onFilaClick ? "group-hover:bg-accent group-focus-visible:bg-accent group-aria-selected:bg-muted" : "group-aria-selected:bg-muted";

  const contenidoCelda = (id: string, fila: T) => <Dibujo render={() => (id === ID_SELECCION ? celdaCasilla(fila) : porId.get(id)?.celda(fila))} />;

  const filaInteractiva = (fila: T) =>
    onFilaClick
      ? {
          tabIndex: 0,
          onClick: () => onFilaClick(fila),
          onKeyDown: (e: KeyboardEvent) => {
            if (e.key === "Enter") onFilaClick(fila);
          },
          className: "cursor-pointer hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
        }
      : {};

  let cuerpo: ReactNode;
  if (error) {
    cuerpo = <ErrorState error={error} onReintentar={onReintentar} titulo={errorTitulo} descripcion={errorDescripcion} />;
  } else if (cargando || datos === undefined) {
    cuerpo = <EsqueletoTabla columnas={visibles.length} filas={filasEsqueleto} oculto={!mostrarCarga} />;
  } else if (datos.length === 0) {
    cuerpo = vacio;
  } else {
    const filas = tabla.getRowModel().rows;
    cuerpo = (
      <>
        {/* Tabla: contenedores de 480 px o más. */}
        <div className="overflow-x-auto @max-[480px]:hidden">
          <table aria-label={etiqueta} className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-surface">
              {tabla.getHeaderGroups().map((g) => (
                <tr key={g.id} className="border-b border-line">
                  {g.headers.map((h) => (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={ariaOrden(h.column.id)}
                      className={cn("h-9 px-3 font-mono text-[11px] font-medium whitespace-nowrap uppercase tracking-[0.1em] text-muted-foreground", clasesColumna(h.column.id))}
                    >
                      <Dibujo render={() => (h.column.id === ID_SELECCION ? encabezadoCasilla() : encabezado(porId.get(h.column.id)!))} />
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-line">
              {filas.map((r) => {
                const { className: claseFila, ...interaccion } = filaInteractiva(r.original);
                return (
                  <tr
                    key={r.id}
                    {...interaccion}
                    aria-selected={seleccion ? idsElegidos.has(r.id) : undefined}
                    className={cn("group h-11 pointer-coarse:h-12 aria-selected:bg-primary/5", claseFila, claseExtra?.(r.original))}
                  >
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className={cn("px-3 py-1.5 text-ink", clasesColumna(c.column.id), porId.get(c.column.id)?.fija && fondoFija)}>
                        {contenidoCelda(c.column.id, r.original)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {/* Tarjetas: contenedores angostos (teléfono). */}
        <ul aria-label={etiqueta} className="hidden divide-y divide-line @max-[480px]:block">
          {filas.map((r) => {
            const celdas = r.getVisibleCells();
            const casilla = celdas.find((c) => c.column.id === ID_SELECCION);
            const [principal, ...resto] = celdas.filter((c) => c.column.id !== ID_SELECCION);
            const { className: claseFila, ...interaccion } = filaInteractiva(r.original);
            return (
              <li key={r.id} {...interaccion} className={cn("px-3 py-3", claseFila, claseExtra?.(r.original))}>
                {principal && (
                  <div className="flex items-center gap-2">
                    {casilla && contenidoCelda(casilla.column.id, r.original)}
                    <div className="min-w-0 flex-1 font-medium text-ink">{contenidoCelda(principal.column.id, r.original)}</div>
                  </div>
                )}
                <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {resto.map((c) => (
                    <div key={c.id} className="contents">
                      <dt className="text-muted-foreground">{porId.get(c.column.id)?.encabezado}</dt>
                      <dd className="text-right text-ink tabular-nums">{contenidoCelda(c.column.id, r.original)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <section aria-label={etiqueta} className={cn("@container overflow-hidden rounded-2xl border border-line bg-surface", className)}>
      {(menuColumnas || barra) && (
        <div className="flex items-center gap-2 border-b border-line px-3 py-0.5">
          <div className="min-w-0 flex-1">{barra}</div>
          {menuColumnas && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Columns3 aria-hidden />
                  {"Columnas"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{"Columnas visibles"}</DropdownMenuLabel>
                {columnas
                  .filter((c) => c.ocultable !== false)
                  .map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.id}
                      checked={elegidas[c.id] !== false}
                      onCheckedChange={(v) => alternar(c.id, v === true)}
                      onSelect={(e) => e.preventDefault()}
                    >
                      {c.encabezado}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      {cuerpo}
      {datos && datos.length > 0 && !error && !cargando && (
        <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5">
          <p className="text-xs text-muted-foreground tabular-nums">{`${total ?? datos.length} ${(total ?? datos.length) === 1 ? "fila" : "filas"}`}</p>
          <div className="flex items-center gap-2">
            {filasPorPagina && (
              <Select value={String(filasPorPagina.valor)} onValueChange={(v) => filasPorPagina.alCambiar(Number(v))}>
                <SelectTrigger size="sm" aria-label={"Filas por página"} className="h-7 w-[4.5rem] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {filasPorPagina.opciones.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {paginacion && paginacion.totalPaginas > 1 && (
              <nav className="flex items-center gap-1">
                <span className="me-1 text-xs text-muted-foreground tabular-nums">{`Página ${paginacion.pagina} de ${paginacion.totalPaginas}`}</span>
                <BotonPagina paginacion={paginacion} destino={paginacion.pagina - 1} etiqueta="Anterior" deshabilitado={paginacion.pagina <= 1}>
                  <ChevronLeft aria-hidden />
                </BotonPagina>
                <BotonPagina paginacion={paginacion} destino={paginacion.pagina + 1} etiqueta="Siguiente" deshabilitado={paginacion.pagina >= paginacion.totalPaginas}>
                  <ChevronRight aria-hidden />
                </BotonPagina>
              </nav>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

type PaginacionDeTabla = { pagina: number; totalPaginas: number; onCambiar: (pagina: number) => void; href?: (pagina: number) => string };

/** Anterior/Siguiente: con `href` un enlace real (sin JS navega; con JS se intercepta y va por `onCambiar`), si no, un botón. */
function BotonPagina({ paginacion, destino, etiqueta, deshabilitado, children }: { paginacion: PaginacionDeTabla; destino: number; etiqueta: string; deshabilitado: boolean; children: ReactNode }) {
  if (!paginacion.href || deshabilitado) {
    return (
      <Button variant="ghost" size="icon" aria-label={etiqueta} disabled={deshabilitado} onClick={() => paginacion.onCambiar(destino)}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="ghost" size="icon">
      <a
        href={paginacion.href(destino)}
        aria-label={etiqueta}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          paginacion.onCambiar(destino);
        }}
      >
        {children}
      </a>
    </Button>
  );
}
