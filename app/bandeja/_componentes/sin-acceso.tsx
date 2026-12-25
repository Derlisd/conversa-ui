"use client";

import { Copy, MessageSquareOff } from "lucide-react";
import { useState } from "react";
import { Button, EmptyState } from "@/components/ui";
import { cambiarBorrador, soltarArchivo, useEntrada } from "@/lib/bandeja/redactor";

/** La conversación abierta dejó de verse. Lo que se estaba escribiendo queda a mano: no se pierde con ella. */
export function SinAcceso({ llave, onVolver }: { llave: string; onVolver(): void }) {
  const { texto, nota, archivo } = useEntrada(llave).borrador;
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  const escrito = [texto, nota].filter((t) => t.trim()).join("\n\n");

  function descartar() {
    if (archivo) soltarArchivo(archivo);
    cambiarBorrador(llave, { texto: "", nota: "", menciones: [], archivo: null });
  }

  return (
    <div className="my-auto flex max-h-full flex-col items-center overflow-y-auto pb-6">
      <div role="alert">
        <EmptyState
          icono={<MessageSquareOff aria-hidden className="size-5" />}
          titulo="Ya no tenés acceso a esta conversación"
          descripcion="Puede que la hayan asignado a otra persona."
          accion={{ etiqueta: "Volver a la lista", onClick: onVolver }}
        />
      </div>
      {(escrito || archivo) && (
        <section aria-label="Lo que estabas escribiendo" className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-3">
          <h3 className="text-xs font-semibold text-muted-foreground">Lo que estabas escribiendo</h3>
          {escrito && <p className="mt-1 max-h-40 overflow-y-auto text-sm break-words whitespace-pre-wrap">{escrito}</p>}
          {archivo && <p className="mt-1 truncate text-sm text-muted-foreground">Archivo: {archivo.name}</p>}
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            {copiado && (
              <p role="status" className="mr-auto text-xs text-muted-foreground">
                {copiado === "si" ? "Copiado" : "No se pudo copiar: seleccionalo a mano"}
              </p>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={descartar}>
              Descartar
            </Button>
            {escrito && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                // Sin https el navegador no da portapapeles.
                onClick={() => void Promise.resolve(navigator.clipboard?.writeText(escrito) ?? Promise.reject()).then(() => setCopiado("si"), () => setCopiado("no"))}
              >
                <Copy aria-hidden />
                Copiar
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
