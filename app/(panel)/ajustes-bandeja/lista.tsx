"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, useTransition, type FormEvent, type ReactNode, type RefObject } from "react";
import { BarraListado, Button, DataTable, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogoConfirmar, EmptyState, type Columna } from "@/components/ui";
import { useListado } from "@/componentes/usar-listado";
import type { EstadoAccion } from "@/lib/formulario";
import { hayBusqueda, type ConfigListado, type Consulta, type Pagina } from "@/lib/listado";
import { Aviso, TextoDeError } from "@/componentes/aviso-de-accion";
import { usePersona } from "../persona";

/** El formulario avisa que está enviando, para que el diálogo no se cierre por Escape o por un clic afuera. */
const Ocupado = createContext<RefObject<boolean> | null>(null);

type Props<T> = {
  ruta: string;
  config: ConfigListado;
  consulta: Consulta;
  lectura: Pagina<T>;
  /** Singular y plural, en minúscula: «etiqueta», «etiquetas». */
  nombres: [string, string];
  genero?: "m" | "f";
  columnas: Columna<T>[];
  nombreDe(item: T): string;
  buscar: string;
  filtros?: ReactNode | ((ir: (filtros: Record<string, string>) => void) => ReactNode);
  vacio: string;
  /** El formulario de alta (sin `item`) o de edición; `alTerminar` cierra el diálogo y muestra el resultado. */
  formulario(item: T | undefined, alTerminar: (r: EstadoAccion) => void, alCancelar: () => void): ReactNode;
  borrar: { mensaje(item: T): string; accion(persona: string, id: string): Promise<EstadoAccion> };
};

/** Un catálogo de los ajustes: búsqueda, filtros y página en el servidor; alta, edición y borrado con confirmación. */
export function ListaAjustes<T extends { id: string }>({ ruta, config, consulta, lectura, nombres: [uno, varios], genero = "f", columnas, nombreDe, buscar, filtros, vacio, formulario, borrar }: Props<T>) {
  const persona = usePersona();
  const router = useRouter();
  const lista = useListado({ ruta, consulta, total: lectura.total, config });
  const [editando, setEditando] = useState<T | "nuevo" | null>(null);
  const [borrando, setBorrando] = useState<T | null>(null);
  const [errorBorrar, setErrorBorrar] = useState<EstadoAccion>({});
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const ocupado = useRef(false);
  const el = genero === "f" ? "la" : "el";
  const nuevo = `${genero === "f" ? "Nueva" : "Nuevo"} ${uno}`;
  const cerrar = () => setEditando(null);
  const abrir = (item: T | "nuevo") => {
    setAviso({});
    setEditando(item);
  };

  const acciones: Columna<T> = {
    id: "acciones",
    encabezado: <span className="sr-only">Acciones</span>,
    prioridad: 1,
    ocultable: false,
    celda: (item) => (
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" aria-label={`Editar ${nombreDe(item)}`} onClick={() => abrir(item)}>
          Editar
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Eliminar ${nombreDe(item)}`}
          onClick={() => {
            setAviso({});
            setErrorBorrar({});
            setBorrando(item);
          }}
        >
          Eliminar
        </Button>
      </div>
    ),
  };

  return (
    <div className="flex flex-col gap-4">
      <Aviso estado={aviso} />
      <div>
        <Button type="button" onClick={() => abrir("nuevo")}>
          {nuevo}
        </Button>
      </div>
      <DataTable
        etiqueta={varios[0].toUpperCase() + varios.slice(1)}
        columnas={[...columnas, acciones]}
        datos={lectura.items}
        getFilaId={(item) => item.id}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={lectura.total}
        orden={lista.orden}
        barra={
          <BarraListado
            busqueda={lista.busqueda(buscar, `Buscar ${varios}`)}
            filtros={typeof filtros === "function" ? filtros((f) => lista.ir({ filtros: f })) : filtros}
            filtrosActivos={Object.keys(consulta.filtros).length}
            onLimpiar={() => router.push(ruta)}
            conteo={`${lectura.total} ${lectura.total === 1 ? uno : varios}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        vacio={
          hayBusqueda(consulta) ? (
            <EmptyState titulo="Nada coincide con la búsqueda." accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => router.push(ruta) }} />
          ) : (
            <EmptyState titulo={`Todavía no hay ${varios}.`} descripcion={vacio} accion={{ etiqueta: `Crear ${genero === "f" ? "la primera" : "el primero"}`, onClick: () => abrir("nuevo") }} />
          )
        }
      />
      <Dialog open={editando !== null} onOpenChange={(a) => !a && !ocupado.current && cerrar()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{editando === "nuevo" ? nuevo : `Editar ${uno}`}</DialogTitle>
          </DialogHeader>
          <Ocupado value={ocupado}>
            {editando !== null &&
              formulario(
                editando === "nuevo" ? undefined : editando,
                (r) => {
                  cerrar();
                  setAviso(r);
                },
                cerrar,
              )}
          </Ocupado>
        </DialogContent>
      </Dialog>
      <DialogoConfirmar
        abierto={borrando !== null}
        titulo={`Eliminar ${el} ${uno}`}
        mensaje={borrando ? `«${nombreDe(borrando)}». ${borrar.mensaje(borrando)}` : ""}
        textoConfirmar={`Eliminar ${el} ${uno}`}
        textoEnviando="Eliminando…"
        destructivo
        enviando={enviando}
        error={errorBorrar.error && <TextoDeError estado={errorBorrar} />}
        confirmarBloqueado={errorBorrar.recargar}
        onCerrar={() => setBorrando(null)}
        onConfirmar={() => {
          if (!borrando) return;
          const { id } = borrando;
          iniciar(async () => {
            const r = await borrar.accion(persona, id);
            if (r.error) setErrorBorrar(r);
            else {
              setBorrando(null);
              setAviso(r);
            }
          });
        }}
      />
    </div>
  );
}

type FormularioProps = {
  /** Devuelve el motivo por el que no se puede guardar, sin llegar a la API. */
  validar?(): string | null;
  /** Con para quién se dibujó la pantalla: es lo primero que recibe cada acción. */
  guardar(persona: string): Promise<EstadoAccion>;
  alTerminar(r: EstadoAccion): void;
  alCancelar(): void;
  textoGuardar: string;
  children: ReactNode;
};

/** El cuerpo de un diálogo de alta o edición: un solo envío a la vez y el rechazo dicho adentro. */
export function Formulario({ validar, guardar, alTerminar, alCancelar, textoGuardar, children }: FormularioProps) {
  const persona = usePersona();
  const [error, setError] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const ocupado = useContext(Ocupado);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const motivo = validar?.();
    if (motivo) return setError({ error: motivo });
    setError({});
    iniciar(async () => {
      if (ocupado) ocupado.current = true;
      const r = await guardar(persona);
      if (ocupado) ocupado.current = false;
      if (r.error) setError(r);
      else alTerminar(r);
    });
  };
  return (
    <form noValidate onSubmit={enviar} className="flex min-w-0 flex-col gap-4">
      {children}
      <Aviso estado={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={alCancelar} disabled={enviando}>
          Cancelar
        </Button>
        <Button type="submit" disabled={enviando || error.recargar}>
          {enviando ? "Guardando…" : textoGuardar}
        </Button>
      </DialogFooter>
    </form>
  );
}
