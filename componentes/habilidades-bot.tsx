"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
    INFORMA: "Cuenta en cuántas cuotas se puede pagar y de cuánto es cada una. Solo a clientes con ficha en Novasis que verifican su cédula o RUC en el chat; al resto le ofrece una persona. No funciona en Instagram ni en Messenger.",
    PROPONE: "Deja la solicitud de crédito preparada y una persona la aprueba.",
  },
  fotos: {
    INFORMA: "Mira las fotos que manda el cliente, busca productos parecidos y pasa los comprobantes de pago a una persona. Cada foto es una consulta de IA (la ves en Costos).",
  },
  seguimiento: {
    HACE: "Le recuerda al cliente el carrito o lo que quedó pensando, con el precio de hoy.",
  },
  descuento_especial: {
    INFORMA: "Cuando el cliente pide un descuento, lo pasa con una persona.",
    PROPONE: "Pide el descuento a quien aprueba en el ERP y le avisa al cliente la respuesta.",
    HACE: "Aplica solo el margen que elegiste en el ERP; por encima, pide aprobación.",
  },
  oportunidades: {
    HACE: "Mueve las oportunidades del CRM del ERP por lo que pasa en la conversación. Necesita «Captura de leads», en Integración con el CRM.",
  },
};

/**
 * Tarjetas de las habilidades del bot: encendido y «Qué puede hacer». Lo que viaja sale de campos ocultos (`hab_<clave>_libertad`,
 * `hab_<clave>_activa`), como el resto del formulario. Una habilidad que exige otra no se puede encender (y se apaga) si la otra está apagada.
 */
export function HabilidadesBot({ disponibles, guardadas, error, enlace, sinTelefono = false, capturaLeads = null }: { disponibles: HabilidadDelBot[]; guardadas: HabilidadesGuardadas | undefined; error?: string; enlace?: string; sinTelefono?: boolean; capturaLeads?: boolean | null }) {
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
    <Card id="bot-habilidades" className="scroll-mt-4">
      <CardHeader>
        <CardTitle>Habilidades</CardTitle>
        <CardDescription>Elegí qué puede hacer el bot en tu negocio. Todo arranca apagado.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error ? (
          <div ref={cajaError} id="bot-habilidades-error">
            <Nota tono="bad">
              {error}
              {enlace ? (
                <>
                  {" "}
                  <Link href={enlace} className="font-medium underline">
                    Ir a Recordatorios
                  </Link>
                </>
              ) : null}
            </Nota>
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
              {h.clave === "descuento_especial" ? (
                <p className="ps-12 text-xs text-muted-foreground">El margen, el máximo y quién aprueba se configuran en el ERP, en Precios del bot. También necesita los Recordatorios prendidos.</p>
              ) : null}
              {h.clave === "descuento_especial" && !activa("seguimiento") && h.falta?.codigo !== "REQUIERE_SEGUIMIENTO" ? (
                <Nota tono="warn">Activá Recordatorios para que el bot le recuerde al cliente un descuento aprobado que no usó.</Nota>
              ) : null}
              {h.clave === "cuotas" && activa(h.clave) && sinTelefono ? <Nota tono="warn">Hoy no tiene efecto: el bot solo atiende por Instagram o Messenger. Conectá WhatsApp (API de Meta) en Canales.</Nota> : null}
              {h.clave === "oportunidades" && activa(h.clave) && capturaLeads === false ? (
                <Nota tono="warn">
                  Hoy no mueve nada: falta «Captura de leads». Prendela en <Link href="/integracion-crm" className="font-medium underline">Integración con el CRM</Link>.
                </Nota>
              ) : null}
              {aviso ? <Nota tono="warn">{aviso}</Nota> : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
