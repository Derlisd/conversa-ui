"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Webhook } from "lucide-react";
import { Button, CLASES_TONO, DataTable, DialogoConfirmar, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { quitarWebhookAction } from "./acciones";

/**
 * Lo que la pantalla dice de un endpoint dado de baja: que lo dimos de baja y cuándo, SIN MÁS. No hay motivo ni autor: los
 * escribió una persona nuestra, y la API ni los manda. Este texto es fijo a propósito.
 */
const TEXTO_DE_BAJA = "Lo dimos de baja";

/** Lo que la tabla pinta de un endpoint, ya formateado (ver `page.tsx`). */
export type FilaWebhook = {
  id: string;
  url: string;
  eventos: string;
  entregas: string;
  registrado: string;
  activo: boolean;
  /** La fecha de la baja, o null si no se dio de baja. */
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
  const [aQuitar, setAQuitar] = useState<FilaWebhook | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [resultado, setResultado] = useState<{ texto: string; n: number } | null>(null);
  const [enviando, iniciar] = useTransition();
  const region = useRef<HTMLDivElement>(null);

  // Con una espera corta: al cerrarse, el diálogo devuelve el foco al botón que lo abrió, y sin esperar eso pisaría al nuestro.
  useEffect(() => {
    if (!resultado) return;
    const t = setTimeout(() => region.current?.focus(), 300);
    return () => clearTimeout(t);
  }, [resultado]);

  const abrir = (fila: FilaWebhook) => {
    setError(undefined);
    setAQuitar(fila);
  };
  const cerrar = () => {
    setAQuitar(null);
    setError(undefined);
  };
  const confirmar = () => {
    if (!aQuitar) return;
    const id = aQuitar.id;
    iniciar(async () => {
      const r = await quitarWebhookAction(id);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAQuitar(null);
      setResultado((previo) => ({ texto: r.hecho ?? "Quitaste el endpoint.", n: (previo?.n ?? 0) + 1 }));
    });
  };

  const columnas: Columna<FilaWebhook>[] = [
    { id: "url", encabezado: "URL", prioridad: 1, celda: (f) => <span className="font-mono text-[12.5px] break-all whitespace-normal">{f.url}</span> },
    {
      id: "estado",
      encabezado: "Estado",
      prioridad: 1,
      celda: (f) =>
        f.baja ? (
          <Etiqueta tono="bad">
            {TEXTO_DE_BAJA} el {f.baja}
          </Etiqueta>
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
        ) : (
          <Button type="button" variant="outline" size="sm" aria-label={`Quitar el endpoint ${f.url}`} onClick={() => abrir(f)}>
            Quitar
          </Button>
        ),
    },
  ];

  const recuento =
    filas.length === 0 ? "Tu empresa todavía no tiene ningún endpoint." : filas.length === 1 ? "Tenés 1 endpoint registrado." : `Tenés ${filas.length} endpoints registrados.`;

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={region}
        role="status"
        tabIndex={-1}
        className={cn("rounded-xl px-3 py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", resultado ? CLASES_TONO.ok : "text-muted-foreground")}
      >
        {resultado ? <>{resultado.texto} </> : null}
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
      {aQuitar ? (
        <DialogoConfirmar
          abierto
          destructivo
          titulo="Quitar el endpoint"
          mensaje={
            <>
              <span className="font-mono break-all">{aQuitar.url}</span>
              <br />
              Dejamos de avisarle a esta URL y se borra el endpoint, con su secreto y sus entregas. No se puede deshacer: para volver a usarla hay que registrarla de nuevo y se genera otro secreto.
            </>
          }
          textoConfirmar="Sí, quitar"
          enviando={enviando}
          error={error}
          onConfirmar={confirmar}
          onCerrar={cerrar}
        />
      ) : null}
    </div>
  );
}
