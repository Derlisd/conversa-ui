"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import type { EstadoAccion } from "@/lib/formulario";
import type { TopesCostos } from "@/lib/costos";
import { formatearNumero } from "@/lib/formato";
import { guardarTopesAction } from "./acciones";
import { Seccion } from "./seccion";

/**
 * Qué hacer cuando se acaban las respuestas incluidas y hasta cuánto gastar. «Sin tope» = campo vacío. Si el plan no permite
 * respuestas extra, esa opción y su tope no se ofrecen; el tope de la clave propia solo aparece si la función está habilitada.
 */
export function Topes({ topes, conClavePropia }: { topes: TopesCostos; conClavePropia: boolean }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(guardarTopesAction, {});
  const campos = [topes.puede_extra ? "extra" : "", conClavePropia ? "clave" : ""].filter(Boolean).join(",");
  return (
    <Seccion id="topes" titulo="Topes de gasto" ayuda="Vos decidís qué pasa cuando se acaban las respuestas incluidas y cuánto estás dispuesto a gastar.">
      <form action={enviar} className="flex max-w-xl flex-col gap-4">
        <input type="hidden" name="campos" value={campos} />
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        {estado.hecho ? (
          <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
            {estado.hecho}
          </div>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-ink">Cuando se acaben las respuestas incluidas</legend>
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="radio" name="al_agotar" value="DERIVAR" defaultChecked={topes.al_agotar === "DERIVAR"} className="mt-1" />
            <span>
              Pasar la conversación a una persona de tu equipo
              <span className="block text-xs text-muted-foreground">El asistente deja de responder y no se cobra nada extra.</span>
            </span>
          </label>
          <label className={`flex items-start gap-2 text-sm ${topes.puede_extra ? "text-ink" : "text-muted-foreground"}`}>
            <input type="radio" name="al_agotar" value="EXTRA" defaultChecked={topes.al_agotar === "EXTRA"} disabled={!topes.puede_extra} className="mt-1" />
            <span>
              Seguir respondiendo con respuestas extra
              <span className="block text-xs text-muted-foreground">
                {topes.puede_extra ? "Cada respuesta extra se cobra según las condiciones de tu plan." : "Tu plan no incluye respuestas extra."}
              </span>
            </span>
          </label>
        </fieldset>

        {topes.puede_extra ? (
          <Campo
            etiqueta="Máximo de respuestas extra por mes"
            ayuda={`Dejalo vacío para no poner tope.${topes.tope_extra_maximo !== null ? ` Tu plan permite hasta ${formatearNumero(topes.tope_extra_maximo)}.` : ""}`}
          >
            <Input name="tope_extra_empresa" type="number" inputMode="numeric" min={0} step={1} defaultValue={topes.tope_extra_empresa ?? ""} placeholder="Sin tope" />
          </Campo>
        ) : null}

        {conClavePropia ? (
          <Campo etiqueta="Máximo de gasto por mes con tu clave propia de IA (en dólares)" ayuda="Dejalo vacío para no poner tope. Tiene que ser mayor a 0.">
            <Input name="tope_clave_propia_usd" type="text" inputMode="decimal" autoComplete="off" defaultValue={topes.tope_clave_propia_usd ?? ""} placeholder="Sin tope" />
          </Campo>
        ) : null}

        <div>
          <BotonEnviar enCurso="Guardando…">Guardar topes</BotonEnviar>
        </div>
      </form>
    </Seccion>
  );
}
