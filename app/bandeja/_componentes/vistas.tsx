"use client";

import { Building2, MoreHorizontal, Plus } from "lucide-react";
import { useContext, useState, type FormEvent } from "react";
import {
  Button,
  Campo,
  Checkbox,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogoConfirmar,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  Nota,
  Skeleton,
} from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { mensajeDeError } from "@/lib/bandeja/errores";
import type { FiltrosBandeja, FiltrosVista, OrdenLista, Pestania, RolUsuario, Vista } from "@/lib/bandeja/tipos";
import type { EstadoUrl } from "@/lib/bandeja/url";
import { EnCaida } from "./caida";
import { describir, type Nombres } from "./filtros";
import { PESTANIAS } from "./navegacion-bandeja";
import { SelectorEquipo, useLectura, type Opcion } from "./selectores";

export function useVistas() {
  const { datos, error, caida, cargando, reintentar } = useLectura<Vista[]>("vistas", (signal) => pedir("vistas", { signal }));
  return { vistas: datos, error, caida, cargando, recargar: reintentar };
}

const ORDENES: Record<OrdenLista, string> = { prioridad: "Prioridad", antiguas: "Más antiguas esperando", recientes: "Más recientes" };

/** Los filtros que la vista aplica (sin la pestaña, que no es un filtro). */
export function filtrosDe(vista: Vista | undefined): FiltrosBandeja {
  const filtros: FiltrosVista = { ...vista?.filtros };
  delete filtros.pestania;
  return filtros;
}

/** La pestaña donde se abre. Las vistas viejas no la traen: «Todas», o «Cerradas» si solo miran esas. */
export function pestaniaDe(vista: Vista): Pestania {
  const { pestania, estado } = vista.filtros;
  if (pestania && Object.hasOwn(PESTANIAS, pestania)) return pestania;
  return estado?.join() === "CERRADA" ? "cerradas" : "todas";
}

type Edicion = { tipo: "nueva" } | { tipo: "renombrar" | "borrar"; vista: Vista };

type Props = {
  url: EstadoUrl;
  /** Los filtros puestos, los de la vista activa incluidos. */
  filtros: FiltrosBandeja;
  nombres: Nombres;
  rol: RolUsuario;
  estado: ReturnType<typeof useVistas>;
  /** `null`: soltar la vista activa. */
  onElegir(vista: Vista | null): void;
};

export function VistasGuardadas({ url, filtros, nombres, rol, estado, onElegir }: Props) {
  const { vistas, error, caida, recargar } = estado;
  const enCaida = useContext(EnCaida) && Boolean(caida);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const cerrar = () => setEdicion(null);
  return (
    <section aria-label="Vistas guardadas" className="flex flex-col gap-0.5">
      <p aria-hidden className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        Vistas guardadas
      </p>
      {!vistas && (!error || enCaida) && (
        <div role="status" aria-label="Cargando las vistas" className="flex flex-col gap-2 px-2.5 py-1">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      )}
      {error && !enCaida && (
        <div role="alert" className="flex flex-col items-start gap-1 px-2.5 text-xs text-bad-ink">
          {error}
          <Button type="button" variant="outline" size="sm" onClick={recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {vistas && !vistas.length && <p className="px-2.5 py-1 text-xs text-muted-foreground">Guardá tus filtros de todos los días como una vista.</p>}
      {vistas?.map((v) => (
        <div key={v.id} className={cn("group/vista flex items-center rounded-lg", v.id === url.vista ? "bg-primary/10 text-primary" : "hover:bg-accent")}>
          <button
            type="button"
            data-cierra-hoja
            aria-current={v.id === url.vista || undefined}
            onClick={() => onElegir(v)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40 pointer-coarse:py-3"
          >
            <span className={cn("truncate", v.id === url.vista && "font-semibold")}>{v.nombre}</span>
            {v.de_empresa && <Building2 role="img" aria-label="De la empresa" className="size-3 shrink-0 text-muted-foreground" />}
          </button>
          {(!v.de_empresa || rol === "ADMIN") && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Opciones de la vista ${v.nombre}`}
                  className="shrink-0 text-muted-foreground pointer-fine:opacity-0 pointer-fine:group-hover/vista:opacity-100 pointer-fine:focus-visible:opacity-100 pointer-fine:data-[state=open]:opacity-100"
                >
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEdicion({ tipo: "renombrar", vista: v })}>Cambiar nombre</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setEdicion({ tipo: "borrar", vista: v })}>
                  Borrar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setEdicion({ tipo: "nueva" })}
        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary/40 pointer-coarse:py-3"
      >
        <Plus aria-hidden className="size-3.5" />
        Nueva vista
      </button>
      {(edicion?.tipo === "nueva" || edicion?.tipo === "renombrar") && (
        <DialogoVista
          vista={edicion.tipo === "renombrar" ? edicion.vista : null}
          filtros={filtros}
          pestania={url.pestania}
          orden={url.orden}
          nombres={nombres}
          rol={rol}
          onCerrar={cerrar}
          onGuardada={(v) => {
            cerrar();
            recargar();
            if (v) onElegir(v);
          }}
        />
      )}
      {edicion?.tipo === "borrar" && (
        <Borrar
          vista={edicion.vista}
          onCerrar={cerrar}
          onBorrada={() => {
            cerrar();
            recargar();
            if (edicion.vista.id === url.vista) onElegir(null);
          }}
        />
      )}
    </section>
  );
}

type DialogoProps = {
  /** `null`: una nueva. */
  vista: Vista | null;
  filtros: FiltrosBandeja;
  pestania: Pestania;
  orden: OrdenLista;
  nombres: Nombres;
  rol: RolUsuario;
  onCerrar(): void;
  onGuardada(creada: Vista | null): void;
};

function DialogoVista({ vista, filtros, pestania, orden, nombres, rol, onCerrar, onGuardada }: DialogoProps) {
  const [nombre, setNombre] = useState(vista?.nombre ?? "");
  const [deEmpresa, setDeEmpresa] = useState(false);
  const [equipo, setEquipo] = useState<Opcion | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resumen = [PESTANIAS[pestania].nombre, ...describir(filtros, nombres).map((a) => a.texto), ...(filtros.q ? [`Búsqueda: ${filtros.q}`] : [])];

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const limpio = nombre.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      if (vista) {
        await pedir(`vistas/${vista.id}`, { metodo: "PATCH", cuerpo: { nombre: limpio } });
        onGuardada(null);
      } else {
        const deTodos = deEmpresa ? { de_empresa: true, ...(equipo && { equipo_id: equipo.id }) } : {};
        onGuardada(await pedir<Vista>("vistas", { metodo: "POST", cuerpo: { nombre: limpio, filtros: { ...filtros, pestania }, orden_lista: orden, ...deTodos } }));
      }
    } catch (fallo) {
      setError(mensajeDeError(fallo));
      setEnviando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && onCerrar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <form onSubmit={guardar} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{vista ? "Cambiar nombre" : "Nueva vista"}</DialogTitle>
            <DialogDescription>
              {vista ? "Los filtros de la vista no cambian." : `Se guarda: ${resumen.join(" · ")}. Orden: ${ORDENES[orden]}.`}
            </DialogDescription>
          </DialogHeader>
          <Campo etiqueta="Nombre" requerido>
            <Input autoFocus maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" />
          </Campo>
          {!vista && rol === "ADMIN" && (
            <>
              <Label variante="opcion" className="flex items-center gap-2">
                <Checkbox checked={deEmpresa} onCheckedChange={(v) => setDeEmpresa(v === true)} />
                De la empresa
              </Label>
              {deEmpresa && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-sm text-muted-foreground">{equipo ? `Solo para ${equipo.nombre}` : "Para todos. Elegí un equipo si es solo para él."}</p>
                  <SelectorEquipo elegido={equipo?.id ?? null} onElegir={(o) => setEquipo((actual) => (actual?.id === o.id ? null : o))} />
                </div>
              )}
            </>
          )}
          {error && (
            <div role="alert">
              <Nota tono="bad">{error}</Nota>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!nombre.trim() || enviando}>
              {enviando ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Borrar({ vista, onCerrar, onBorrada }: { vista: Vista; onCerrar(): void; onBorrada(): void }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function borrar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(`vistas/${vista.id}`, { metodo: "DELETE" });
      onBorrada();
    } catch (fallo) {
      setError(mensajeDeError(fallo));
      setEnviando(false);
    }
  }
  return (
    <DialogoConfirmar
      abierto
      titulo="Borrar la vista"
      mensaje={vista.de_empresa ? `«${vista.nombre}» deja de verse para todos. Las conversaciones no cambian.` : `Se borra «${vista.nombre}». Las conversaciones no cambian.`}
      textoConfirmar="Borrar"
      destructivo
      enviando={enviando}
      error={error}
      onConfirmar={() => void borrar()}
      onCerrar={onCerrar}
    />
  );
}
