"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button, Campo, Etiqueta, Textarea } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { type Aprendizaje, MAX_RESPUESTA_APRENDER } from "@/lib/aprender";
import { usePersona } from "../../persona";
import { actualizarRespuestaAction, mantenerRespuestaAction, type EstadoAprenderAccion } from "./acciones";

/** Lo que el bot ya usa y la página de la empresa ahora dice distinto. */
export function Cambios({ cambios }: { cambios: Aprendizaje[] }) {
  if (!cambios.length) return null;
  return (
    <section aria-labelledby="aprender-cambios" className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id="aprender-cambios" className="font-display text-lg font-semibold">
          Tu página cambió ({cambios.length})
        </h2>
        <p className="text-sm text-muted-foreground">El bot sigue contestando lo de antes hasta que lo actualices.</p>
      </div>
      {cambios.map((c) => (
        <TarjetaCambio key={`${c.id}-${c.cambio?.en}`} tema={c} />
      ))}
    </section>
  );
}

function TarjetaCambio({ tema }: { tema: Aprendizaje }) {
  const persona = usePersona();
  const [respuesta, setRespuesta] = useState(tema.cambio?.respuesta ?? "");
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [ocupado, iniciar] = useTransition();
  const quitar = !tema.cambio?.respuesta;
  const correr = (accion: () => Promise<EstadoAprenderAccion>) => {
    setAviso({});
    iniciar(async () => setAviso(await accion()));
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!quitar && !respuesta.trim()) return setAviso({ error: "Escribí la respuesta." });
    correr(() => actualizarRespuestaAction(persona, tema.id, quitar ? null : respuesta));
  };
  return (
    <article aria-label={`Cambio: ${tema.pregunta}`} className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-0 font-display text-base font-semibold break-words">{tema.pregunta}</h3>
        <Etiqueta tono="warn">{quitar ? "Ya no aparece" : "Dice otra cosa"}</Etiqueta>
        {tema.fuente && <span className="min-w-0 text-xs break-all text-muted-foreground">En {tema.fuente}</span>}
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Hoy el bot contesta</p>
          <p className="mt-1 break-words">{tema.respuesta}</p>
        </div>
        {quitar ? (
          <p>Tu página ya no dice esto. Si dejó de valer, quitáselo al bot.</p>
        ) : (
          <Campo etiqueta="Pasaría a contestar" ayuda={tema.cambio?.cita ? `Tu página dice: «${tema.cambio.cita}»` : undefined}>
            <Textarea rows={3} value={respuesta} maxLength={MAX_RESPUESTA_APRENDER} onChange={(e) => setRespuesta(e.target.value)} />
          </Campo>
        )}
        <Aviso estado={aviso} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={ocupado}>
            {quitar ? "Quitar del bot" : "Actualizar"}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => correr(() => mantenerRespuestaAction(persona, tema.id))}>
            Dejar como está
          </Button>
        </div>
      </form>
    </article>
  );
}
