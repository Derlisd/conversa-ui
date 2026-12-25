"use client";

import { KeyRound } from "lucide-react";
import { Button, CLASES_TONO, DataTable, DialogoConfirmar, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { ConfirmarSinJs, useHidratado } from "../confirmar-sin-js";
import { usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { revocarLlaveAction } from "./acciones";

const CONSECUENCIA = "El sistema que use esta llave deja de poder entrar en el acto, y no se puede deshacer: habría que crear otra llave.";

/** Lo que la tabla pinta de una llave, ya formateado (ver `page.tsx`). */
export type FilaLlave = {
  id: string;
  nombre: string;
  prefijo: string;
  permisos: string;
  canales: string;
  ultimoUso: string;
  creada: string;
  /** La fecha en que se revocó, o null si sigue activa. */
  revocada: string | null;
};

/**
 * La lista de llaves, con "Revocar" detrás de un diálogo que NOMBRA la consecuencia. El resultado se dice en una región viva
 * (`role="status"`) y se le da el foco (ver `useConfirmarFila`). La región se pinta recién cuando hay algo que decir. Antes de
 * hidratar, cada fila ofrece `ConfirmarSinJs` (un POST real). Si la acción falla, el motivo se queda DENTRO del diálogo, que sigue abierto.
 */
export function TablaLlaves({ filas, estado = "activas" }: { filas: FilaLlave[]; estado?: "activas" | "revocadas" | "todas" }) {
  const persona = usePersona();
  const { region, ...c } = useConfirmarFila<FilaLlave>(revocarLlaveAction, "Revocaste la llave.");
  const hidratado = useHidratado();

  const columnas: Columna<FilaLlave>[] = [
    { id: "nombre", encabezado: "Nombre", prioridad: 1, celda: (f) => <span className="font-medium">{f.nombre}</span> },
    {
      id: "estado",
      encabezado: "Estado",
      prioridad: 1,
      celda: (f) => (f.revocada ? <Etiqueta tono="bad">Revocada el {f.revocada}</Etiqueta> : <Etiqueta tono="ok">Activa</Etiqueta>),
    },
    { id: "prefijo", encabezado: "Comienza con", prioridad: 2, celda: (f) => <span className="font-mono text-[12.5px]">{f.prefijo}…</span> },
    { id: "permisos", encabezado: "Permisos", prioridad: 2, celda: (f) => <span className="break-words whitespace-normal">{f.permisos}</span> },
    { id: "canales", encabezado: "Canales", prioridad: 3, celda: (f) => <span className="break-words whitespace-normal">{f.canales || "—"}</span> },
    { id: "ultimoUso", encabezado: "Último uso", prioridad: 3, celda: (f) => <span className="font-mono text-[12.5px]">{f.ultimoUso}</span> },
    { id: "creada", encabezado: "Creada", prioridad: 3, celda: (f) => <span className="font-mono text-[12.5px]">{f.creada}</span> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      alinear: "derecha",
      celda: (f) =>
        f.revocada ? null : hidratado ? (
          <Button type="button" variant="outline" size="sm" aria-label={`Revocar la llave ${f.nombre}`} onClick={() => c.abrir(f)}>
            Revocar
          </Button>
        ) : (
          <ConfirmarSinJs etiqueta="Revocar" consecuencia={CONSECUENCIA} confirmar="Sí, revocar" enCurso="Revocando…" accion={revocarLlaveAction.bind(null, persona, f.id)} />
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {c.resultado ? (
        <div
          ref={region}
          role="status"
          tabIndex={-1}
          className={cn("rounded-xl px-3 py-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", CLASES_TONO.ok)}
        >
          {c.resultado}
        </div>
      ) : null}
      <DataTable
        etiqueta="Llaves"
        columnas={columnas}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        vacio={
          <EmptyState
            icono={<KeyRound className="size-5" aria-hidden />}
            titulo={estado === "revocadas" ? "No hay llaves revocadas" : estado === "todas" ? "Tu empresa todavía no tiene ninguna llave" : "No hay llaves activas"}
            descripcion={
              estado === "revocadas"
                ? "Las llaves que revoques van a aparecer acá."
                : "Creá una con el formulario de abajo: con ella un sistema tuyo podrá usar Novasis Conecta."
            }
          />
        }
      />
      {c.fila ? (
        <DialogoConfirmar
          key={c.fila.id}
          abierto={c.abierto}
          destructivo
          titulo={`Revocar «${c.fila.nombre}»`}
          mensaje={CONSECUENCIA}
          textoConfirmar="Sí, revocar"
          textoEnviando="Revocando…"
          enviando={c.enviando}
          error={c.error}
          confirmarBloqueado={c.bloqueado}
          onConfirmar={c.confirmar}
          onCerrar={c.cerrar}
          alCerrarFoco={c.alCerrarFoco}
        />
      ) : null}
    </div>
  );
}
