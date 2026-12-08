"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { KeyRound } from "lucide-react";
import { Button, CLASES_TONO, DataTable, DialogoConfirmar, EmptyState, Etiqueta, cn, type Columna } from "@/components/ui";
import { revocarLlaveAction } from "./acciones";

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
 * (`role="status"`) y se le da el foco: después de revocar, el botón se va y el foco caería a `<body>`. La región se pinta
 * recién cuando hay algo que decir. Si la acción falla, el motivo se queda DENTRO del diálogo, que sigue abierto.
 */
export function TablaLlaves({ filas }: { filas: FilaLlave[] }) {
  const [aRevocar, setARevocar] = useState<FilaLlave | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [resultado, setResultado] = useState<{ texto: string; n: number } | null>(null);
  const [enviando, iniciar] = useTransition();
  const region = useRef<HTMLDivElement>(null);

  // El foco va a lo que se anuncia. Con una espera corta: al cerrarse, el diálogo devuelve el foco al botón que lo abrió, y
  // sin esperar ese devolver pisaría al nuestro.
  useEffect(() => {
    if (!resultado) return;
    const t = setTimeout(() => region.current?.focus(), 300);
    return () => clearTimeout(t);
  }, [resultado]);

  const abrir = (fila: FilaLlave) => {
    setError(undefined);
    setARevocar(fila);
  };
  const cerrar = () => {
    setARevocar(null);
    setError(undefined);
  };
  const confirmar = () => {
    if (!aRevocar) return;
    const id = aRevocar.id;
    iniciar(async () => {
      const r = await revocarLlaveAction(id);
      if (r.error) {
        setError(r.error);
        return;
      }
      setARevocar(null);
      setResultado((previo) => ({ texto: r.hecho ?? "Revocaste la llave.", n: (previo?.n ?? 0) + 1 }));
    });
  };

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
        f.revocada ? null : (
          <Button type="button" variant="outline" size="sm" aria-label={`Revocar la llave ${f.nombre}`} onClick={() => abrir(f)}>
            Revocar
          </Button>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {resultado ? (
        <div
          ref={region}
          role="status"
          tabIndex={-1}
          className={cn("rounded-xl px-3 py-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", CLASES_TONO.ok)}
        >
          {resultado.texto}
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
            titulo="Tu empresa todavía no tiene ninguna llave"
            descripcion="Creá la primera con el formulario de abajo: con ella un sistema tuyo podrá usar Conversa."
          />
        }
      />
      {aRevocar ? (
        <DialogoConfirmar
          abierto
          destructivo
          titulo={`Revocar «${aRevocar.nombre}»`}
          mensaje="El sistema que use esta llave deja de poder entrar en el acto, y no se puede deshacer: habría que crear otra llave."
          textoConfirmar="Sí, revocar"
          enviando={enviando}
          error={error}
          onConfirmar={confirmar}
          onCerrar={cerrar}
        />
      ) : null}
    </div>
  );
}
