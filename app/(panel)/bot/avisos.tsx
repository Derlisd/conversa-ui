"use client";

import { BellRing, ChevronDown } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Aviso } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { BotonEnviar, Button, Campo, Input, Nota, Switch } from "@/components/ui";
import { type AvisosBotPanel, leerEmails } from "@/lib/avisos-bot";
import { formatearFecha, formatearHora } from "@/lib/formato";
import type { EstadoAccion } from "@/lib/formulario";
import { useAccionDeLaPersona, usePersona } from "../persona";
import { guardarAvisosBotAction, probarAvisosBotAction } from "./avisos-acciones";

const cuando = (iso: string) => `${formatearFecha(iso)}, ${formatearHora(new Date(iso))}`;
const comoTermino = (h: AvisosBotPanel["historial"][number]): string =>
  h.resuelta_en === null ? "sigue sin funcionar" : `${h.recuperada ? "se resolvió" : "dejó de usarse"} el ${cuando(h.resuelta_en)}`;

/** A quién se le avisa cuando algo del bot deja de funcionar, y qué se avisó. */
export function AjustesDeAvisos({ datos }: { datos: AvisosBotPanel }) {
  const persona = usePersona();
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(useAccionDeLaPersona(guardarAvisosBotAction), {});
  const [porEmail, setPorEmail] = useState(datos.por_email);
  const [emails, setEmails] = useState(datos.emails.join(", "));
  const [prueba, setPrueba] = useState<EstadoAccion>({});
  const [probando, probar] = useTransition();
  const sinGuardar = porEmail !== datos.por_email || leerEmails(emails).join() !== datos.emails.join();
  return (
    <section id="bot-avisos" aria-labelledby="bot-avisos-t" className="flex scroll-mt-4 flex-col gap-4 rounded-xl border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <BellRing aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          <h2 id="bot-avisos-t" className="font-semibold">
            Avisos
          </h2>
          <p className="text-muted-foreground">Revisamos el bot cada 5 minutos. Si algo que funcionaba deja de funcionar, te avisamos en el panel y en la bandeja, y cuando vuelve también te enterás.</p>
        </div>
      </div>
      {!datos.correo_disponible && <Nota>Por ahora los avisos salen solo en el panel y en la bandeja: el envío por email lo habilita el equipo de Novasis Conecta. Lo que guardes acá queda listo para ese momento.</Nota>}
      <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex max-w-xl flex-col gap-4">
        <input type="hidden" name="por_email" value={porEmail ? "si" : "no"} />
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={porEmail} onCheckedChange={setPorEmail} />
          Avisar también por email
        </label>
        <div hidden={!porEmail}>
          <Campo etiqueta="A quién" ayuda={`Hasta 5, separados por coma. Vacío: a los administradores${datos.administradores.length > 0 ? ` (${datos.administradores.join(", ")})` : ""}.`}>
            <Input name="emails" type="text" inputMode="email" autoComplete="off" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="Los administradores" />
          </Campo>
        </div>
        <Aviso estado={sinGuardar && estado.hecho ? {} : estado} />
        <div className="flex flex-wrap items-center gap-2">
          <BotonEnviar enCurso="Guardando…">Guardar avisos</BotonEnviar>
          {datos.correo_disponible && porEmail && (
            <Button type="button" variant="outline" disabled={probando || sinGuardar} onClick={() => probar(async () => setPrueba(await probarAvisosBotAction(persona)))}>
              {probando ? "Mandando…" : "Mandar una prueba"}
            </Button>
          )}
          {datos.correo_disponible && porEmail && sinGuardar && <span className="text-xs text-muted-foreground">Guardá para poder probar.</span>}
        </div>
        <Aviso estado={prueba} />
      </form>
      {datos.historial.length > 0 && (
        <details className="group border-t border-line pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            Qué pasó en los últimos 30 días
          </summary>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {datos.historial.map((h) => (
              <li key={h.id}>
                <p>{h.titulo}</p>
                <p className="text-xs text-muted-foreground">
                  Desde el {cuando(h.desde)}; {comoTermino(h)}.{h.avisado && " Se avisó por email."}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
