"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import { guardarCuentaMeta, type EstadoCuentaMeta } from "../../../costos-empresas/acciones";

/**
 * La zona horaria y la moneda de la cuenta de Meta de un canal: definen el mes de los mensajes gratis y la moneda del cobro. El formulario
 * viene precargado con lo guardado y viajan siempre los dos campos (la API los exige), así que guardar uno no toca el otro. Vaciar un campo con valor lo borra
 * (queda «no informado»: se supone Asunción y dólares y el costo queda «estimado»), y la pantalla lo dice. Rige para lo que se asiente
 * de ahí en adelante.
 */
export function CuentaMeta({ tenantId, canalId, identificador, zonaGuardada, monedaGuardada }: { tenantId: string; canalId: string; identificador: string; zonaGuardada: string | null; monedaGuardada: string | null }) {
  const [estado, enviar] = useActionState<EstadoCuentaMeta, FormData>(guardarCuentaMeta.bind(null, tenantId, canalId), {});
  const [zona, setZona] = useState(zonaGuardada ?? "");
  const [moneda, setMoneda] = useState(monedaGuardada ?? "");
  const borraZona = Boolean(zonaGuardada) && zona.trim() === "";
  const borraMoneda = Boolean(monedaGuardada) && moneda.trim() === "";
  return (
    <form action={enviar} className="flex flex-col gap-3 rounded-xl border border-line p-3" aria-label={`Cuenta de Meta del canal ${identificador}`}>
      <p className="m-0 text-sm font-medium text-ink">
        Canal <span className="font-mono">{identificador}</span>
      </p>
      {estado.error && !estado.campo ? <Nota tono="bad">{estado.error}</Nota> : null}
      {estado.hecho ? (
        <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}
      <input type="hidden" name="zona_horaria_guardada" value={zonaGuardada ?? ""} />
      <input type="hidden" name="moneda_guardada" value={monedaGuardada ?? ""} />
      <div className="grid gap-3 @sm:grid-cols-2">
        <Campo etiqueta="Zona horaria de la cuenta" error={estado.campo === "zona_horaria" ? estado.error : undefined} ayuda={borraZona ? `Al guardar se borra la zona guardada (${zonaGuardada}) y se supone Asunción.` : "Por ejemplo America/Asuncion. Vacío: se supone Asunción."}>
          <Input name="zona_horaria" type="text" autoComplete="off" value={zona} onChange={(e) => setZona(e.target.value)} className="font-mono" />
        </Campo>
        <Campo etiqueta="Moneda de la cuenta" error={estado.campo === "moneda" ? estado.error : undefined} ayuda={borraMoneda ? `Al guardar se borra la moneda guardada (${monedaGuardada}) y se supone dólares.` : "Tres letras, por ejemplo USD. Vacío: se supone dólares."}>
          <Input name="moneda" type="text" autoComplete="off" maxLength={3} value={moneda} onChange={(e) => setMoneda(e.target.value.toUpperCase())} className="font-mono uppercase" />
        </Campo>
      </div>
      <div>
        <BotonEnviar enCurso="Guardando…">Guardar cuenta de Meta</BotonEnviar>
      </div>
    </form>
  );
}
