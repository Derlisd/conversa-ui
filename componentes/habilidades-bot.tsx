"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Label, Nota, Switch } from "@/components/ui";
import { HABILIDAD_REQUERIDA, NOMBRE_DE_LA_LIBERTAD } from "@/lib/bot-constantes";
import type { HabilidadDelBot, HabilidadesGuardadas, LibertadDelBot } from "@/lib/panel";

/** Qué significa cada opción en cada habilidad, escrito para quien administra el negocio. */
const AYUDA: Record<string, Partial<Record<LibertadDelBot, string>>> = {
  condiciones_comerciales: {
    INFORMA: "Cuenta los precios y promociones que corresponden al cliente. Para comprar, lo pasa con una persona.",
    HACE: "Además toma el pedido con ese precio.",
  },
  cuotas: {
    INFORMA: "Cuenta en cuántas cuotas se puede pagar y de cuánto es cada una.",
    PROPONE: "Deja la solicitud de crédito preparada y una persona la aprueba.",
  },
  fotos: {
    INFORMA: "Mira las fotos que manda el cliente, busca productos parecidos y pasa los comprobantes de pago a una persona. Cada foto es una consulta de IA (la ves en Costos).",
  },
  seguimiento: {
    HACE: "Le recuerda al cliente el carrito o lo que quedó pensando, con el precio de hoy.",
  },
  oportunidades: {
    HACE: "Mueve las oportunidades del CRM del ERP por lo que pasa en la conversación.",
  },
};

/**
 * Tarjetas de las habilidades del bot: encendido y «Qué puede hacer». Lo que viaja sale de campos ocultos (`hab_<clave>_libertad`,
 * `hab_<clave>_activa`), como el resto del formulario. Una habilidad que exige otra no se puede encender (y se apaga) si la otra está apagada.
 */
export function HabilidadesBot({ disponibles, guardadas, error }: { disponibles: HabilidadDelBot[]; guardadas: HabilidadesGuardadas | undefined; error?: string }) {
  const [estado, setEstado] = useState<HabilidadesGuardadas>(() =>
    Object.fromEntries(disponibles.map((h) => [h.clave, { activa: guardadas?.[h.clave]?.activa === true, libertad: guardadas?.[h.clave]?.libertad ?? h.libertades[0] }])),
  );
  // Un error de esta tarjeta se lleva la vista: si no, queda arriba del formulario, fuera de lo que se está tocando.
  const cajaError = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) cajaError.current?.scrollIntoView?.({ block: "center" });
  }, [error]);
  const nombreDe = (clave: string) => disponibles.find((h) => h.clave === clave)?.nombre ?? clave;
  // Lo que rige de verdad: una habilidad queda apagada si falta la que requiere.
  const requiereFaltante = (clave: string): boolean => {
    const r = HABILIDAD_REQUERIDA[clave];
    return r !== undefined && !(estado[r]?.activa && !requiereFaltante(r));
  };
  const activa = (clave: string) => estado[clave]?.activa === true && !requiereFaltante(clave);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Habilidades</CardTitle>
        <CardDescription>Elegí qué puede hacer el bot en tu negocio. Todo arranca apagado. Todo arranca apagado.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error ? (
          <div ref={cajaError} id="bot-habilidades-error">
            <Nota tono="bad">{error}</Nota>
          </div>
        ) : null}
        {disponibles.map((h) => {
          const id = `bot-habilidad-${h.clave}`;
          const bloqueada = requiereFaltante(h.clave);
          const libertad = estado[h.clave].libertad;
          const aviso = bloqueada ? `Primero activá «${nombreDe(HABILIDAD_REQUERIDA[h.clave])}».` : h.falta && h.falta.codigo !== "REQUIERE_HABILIDAD" ? h.falta.mensaje : null;
          return (
            <div key={h.clave} className="flex flex-col gap-3 rounded-xl border p-4">
              <div className="flex items-start gap-3">
                <Switch id={id} checked={activa(h.clave)} disabled={bloqueada} onCheckedChange={(on) => setEstado((e) => ({ ...e, [h.clave]: { ...e[h.clave], activa: on } }))} className="mt-0.5" />
                <Label variante="opcion" htmlFor={id}>
                  {h.nombre}
                </Label>
              </div>
              <input type="hidden" name={`hab_${h.clave}_libertad`} value={libertad} />
              {activa(h.clave) ? <input type="hidden" name={`hab_${h.clave}_activa`} value="on" /> : null}
              <fieldset className="flex flex-col gap-2 ps-12" disabled={bloqueada}>
                <legend className="mb-1 text-xs font-medium text-muted-foreground">Qué puede hacer</legend>
                {h.libertades.map((l) => (
                  <label key={l} className="flex items-start gap-2 text-sm">
                    <input type="radio" name={`ui_${id}`} value={l} checked={libertad === l} onChange={() => setEstado((e) => ({ ...e, [h.clave]: { ...e[h.clave], libertad: l } }))} className="mt-1" />
                    <span>
                      <span className="font-medium">{NOMBRE_DE_LA_LIBERTAD[l as keyof typeof NOMBRE_DE_LA_LIBERTAD] ?? l}</span>
                      {AYUDA[h.clave]?.[l] ? <span className="block text-xs text-muted-foreground">{AYUDA[h.clave]?.[l]}</span> : null}
                    </span>
                  </label>
                ))}
              </fieldset>
              {h.clave === "condiciones_comerciales" && activa(h.clave) ? <p className="ps-12 text-xs text-muted-foreground">Al activarla, el bot revisa cada precio antes de enviarlo.</p> : null}
              {aviso ? <Nota tono="warn">{aviso}</Nota> : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
