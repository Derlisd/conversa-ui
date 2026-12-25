"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, Campo, Card, CardContent, CardHeader, CardTitle, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { DIAS_DEL_BOT } from "@/lib/bot-constantes";
import type { EstadoAccion } from "@/lib/formulario";
import type { AtencionPersona } from "@/lib/ruteo-tipos";
import { diaEnParaguay } from "@/lib/ruteo-fechas";
import { Casilla } from "../../ruteo/campos";

const DIA: Record<(typeof DIAS_DEL_BOT)[number], string> = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };

export function FormularioAtencion({ persona, esAdmin, guardar }: { persona: AtencionPersona; esAdmin: boolean; guardar: (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion> }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(guardar, {});
  const [hereda, setHereda] = useState(Object.keys(persona.horario).length === 0);
  const [cerrados, setCerrados] = useState<Record<string, boolean>>(Object.fromEntries(DIAS_DEL_BOT.map((d) => [d, !persona.horario[d]?.length])));
  return (
    <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-5">
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
      {estado.hecho ? (
        <div role="status">
          <Nota tono="ok">{estado.hecho}</Nota>
        </div>
      ) : null}
      {persona.ausente_hasta ? <Nota tono="warn">{`Tiene una ausencia cargada hasta el ${diaEnParaguay(persona.ausente_hasta).split("-").reverse().join("/")}.`}</Nota> : null}
      {!persona.con_chatwoot ? <Nota tono="warn">Todavía no tiene acceso a la bandeja de Chatwoot, así que no se le pueden asignar conversaciones.</Nota> : null}
      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-base font-semibold">Cómo lo ve el cliente</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Campo etiqueta="Nombre que ve el cliente" ayuda="Es el nombre que usa el aviso «Te paso con…». Vacío = se usa tu primer nombre.">
            <Input name="alias_publico" maxLength={40} defaultValue={persona.alias_publico ?? ""} />
          </Campo>
          {esAdmin ? (
            <Casilla nombre="visible_para_clientes" defecto={persona.visible_para_clientes} etiqueta="Mostrar su nombre al cliente" ayuda="Si está apagado, el aviso al cliente no lo nombra." />
          ) : (
            <p className="text-xs text-muted-foreground">{persona.visible_para_clientes ? "Tu nombre se le muestra al cliente." : "Tu nombre no se le muestra al cliente. Lo define un administrador."}</p>
          )}
        </CardContent>
      </Card>
      <Card className="gap-4 py-5">
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-base font-semibold">Horario de atención</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="hereda" checked={hereda} onChange={(e) => setHereda(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            Usar el horario de la empresa
          </label>
          {hereda ? null : (
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Horario propio</legend>
              {DIAS_DEL_BOT.map((dia) => {
                const rangos = persona.horario[dia]?.length ? persona.horario[dia] : [{ desde: "08:00", hasta: "17:00" }];
                return (
                  <div key={dia} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="w-24 text-sm text-ink">{DIA[dia]}</span>
                    {rangos.map((r, i) => (
                      <span key={i} className="flex items-center gap-2">
                        <Input type="time" name={`${dia}_desde`} defaultValue={r.desde} disabled={cerrados[dia]} aria-label={`${DIA[dia]}, desde`} className="w-32" />
                        <span aria-hidden className="text-muted-foreground">a</span>
                        <Input type="time" name={`${dia}_hasta`} defaultValue={r.hasta} disabled={cerrados[dia]} aria-label={`${DIA[dia]}, hasta`} className="w-32" />
                      </span>
                    ))}
                    {cerrados[dia] ? <input type="hidden" name={`${dia}_cerrado`} value="on" /> : null}
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!cerrados[dia]} onChange={(e) => setCerrados((c) => ({ ...c, [dia]: !e.target.checked }))} className="size-4 accent-[var(--primary)]" />
                      Abierto
                    </label>
                  </div>
                );
              })}
            </fieldset>
          )}
        </CardContent>
      </Card>
      <div>
        <BotonEnviar enCurso="Guardando…">Guardar</BotonEnviar>
      </div>
    </form>
  );
}
