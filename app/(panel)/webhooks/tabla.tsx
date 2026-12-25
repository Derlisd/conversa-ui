"use client";

import { Webhook } from "lucide-react";
import { Button, CLASES_TONO, DataTable, DialogoConfirmar, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { ConfirmarSinJs, useHidratado } from "../confirmar-sin-js";
import { usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { quitarWebhookAction } from "./acciones";

const CONSECUENCIA = "Dejamos de avisarle a esta URL y se borra el endpoint, con su secreto y sus entregas. No se puede deshacer: para volver a usarla hay que registrarla de nuevo y se genera otro secreto.";

/** Lo que la tabla pinta de un endpoint, ya formateado (ver `page.tsx`). */
export type FilaWebhook = {
  id: string;
  url: string;
  eventos: string;
  entregas: string;
  registrado: string;
  activo: boolean;
  /** El texto entero de la baja ("Lo dimos de baja el 17 may 2026"), o null si no se dio de baja. */
  baja: string | null;
};

/**
 * La lista de endpoints, con "Quitar" detrás de un diálogo que NOMBRA lo que se pierde. Un endpoint que dimos de baja NO se
 * ofrece para quitar: `DELETE` borra la fila entera, con la constancia de la baja, y la API no distingue a quien lo quita de
 * quien lo dio de baja (el arreglo de fondo es de la API).
 *
 * La fila de un endpoint quitado desaparece con cualquier mensaje que llevara adentro: el resultado lo dice una región viva
 * (`role="status"`) que NO se va, junto con el recuento, y recibe el foco (que si no caería a `<body>`).
 */
export function TablaWebhooks({ filas }: { filas: FilaWebhook[] }) {
  const persona = usePersona();
  const { region, ...c } = useConfirmarFila<FilaWebhook>(quitarWebhookAction, "Quitaste el endpoint.");
  const hidratado = useHidratado();

  const columnas: Columna<FilaWebhook>[] = [
    { id: "url", encabezado: "URL", prioridad: 1, celda: (f) => <span className="font-mono text-[12.5px] break-all whitespace-normal">{f.url}</span> },
    {
      id: "estado",
      encabezado: "Estado",
      prioridad: 1,
      celda: (f) =>
        f.baja ? (
          <Etiqueta tono="bad">{f.baja}</Etiqueta>
        ) : (
          <Etiqueta tono={f.activo ? "ok" : "neutro"}>{f.activo ? "Activo" : "Inactivo"}</Etiqueta>
        ),
    },
    { id: "eventos", encabezado: "Eventos", prioridad: 2, celda: (f) => <span className="break-words whitespace-normal">{f.eventos}</span> },
    { id: "entregas", encabezado: "Entregas", prioridad: 2, celda: (f) => <span className="font-mono text-[12.5px] whitespace-normal">{f.entregas}</span> },
    { id: "registrado", encabezado: "Registrado", prioridad: 3, celda: (f) => <span className="font-mono text-[12.5px]">{f.registrado}</span> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      alinear: "derecha",
      celda: (f) =>
        f.baja ? (
          <span className="text-xs whitespace-normal text-muted-foreground">Este endpoint no se puede quitar desde acá.</span>
        ) : hidratado ? (
          <Button type="button" variant="outline" size="sm" aria-label={`Quitar el endpoint ${f.url}`} onClick={() => c.abrir(f)}>
            Quitar
          </Button>
        ) : (
          <ConfirmarSinJs etiqueta="Quitar" consecuencia={CONSECUENCIA} confirmar="Sí, quitar" enCurso="Quitando…" accion={quitarWebhookAction.bind(null, persona, f.id)} />
        ),
    },
  ];

  // Con la lista vacía el recuento calla: ya lo dice el estado vacío de la tabla.
  const recuento =
    filas.length === 0 ? "" : filas.length === 1 ? "Tenés 1 endpoint registrado." : `Tenés ${filas.length} endpoints registrados.`;

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={region}
        role="status"
        tabIndex={-1}
        className={cn("rounded-xl px-3 py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", c.resultado ? CLASES_TONO.ok : "text-muted-foreground")}
      >
        {c.resultado ? <>{c.resultado} </> : null}
        {recuento}
      </div>
      <DataTable
        etiqueta="Endpoints"
        columnas={columnas}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        vacio={
          <EmptyState
            icono={<Webhook className="size-5" aria-hidden />}
            titulo="Todavía no registraste ningún endpoint"
            descripcion="Registrá uno con el formulario de abajo: le avisaremos a esa dirección cuando llegue un mensaje o cambie el estado de un envío."
          />
        }
      />
      {c.fila ? (
        <DialogoConfirmar
          key={c.fila.id}
          abierto={c.abierto}
          destructivo
          titulo="Quitar el endpoint"
          mensaje={
            <>
              <span className="font-mono break-all">{c.fila.url}</span>
              <br />
              {CONSECUENCIA}
            </>
          }
          textoConfirmar="Sí, quitar"
          textoEnviando="Quitando…"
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
