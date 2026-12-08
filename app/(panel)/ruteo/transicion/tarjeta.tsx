"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button, Campo, Card, CardContent, CardHeader, CardTitle, Etiqueta, Nota, Textarea } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import type { Tarjeta } from "@/lib/ruteo-tipos";
import { enlaceConTexto, PASOS_WHATSAPP_BUSINESS, respuestaConEnlace } from "./enlace";
import { CodigoQr } from "./qr";

function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);
  const [fallo, setFallo] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(texto);
            setFallo(false);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            setFallo(true);
          }
        }}
      >
        {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copiado ? "Copiado" : etiqueta}
      </Button>
      {fallo ? <span role="alert" className="text-xs text-bad-ink">No pudimos copiar: seleccionalo y copialo a mano.</span> : null}
    </>
  );
}

/** Una tarjeta por vendedor vinculado: código, enlace editable, respuesta automática, QR y los pasos para WhatsApp Business. */
export function TarjetaTransicion({ tarjeta, migrado }: { tarjeta: Tarjeta; migrado?: { porcentaje: number; migrados: number; total: number } }) {
  const [texto, setTexto] = useState(tarjeta.textoEnlace);
  const enlace = tarjeta.enlace ? enlaceConTexto(tarjeta.enlace, texto) : null;
  const respuesta = tarjeta.respuestaAutomatica && tarjeta.enlace && enlace ? respuestaConEnlace(tarjeta.respuestaAutomatica, tarjeta.enlace, enlace) : tarjeta.respuestaAutomatica;
  return (
    <Card className="gap-4 py-5" role="region" aria-label={`Transición de ${tarjeta.vendedorNombre}`}>
      <CardHeader>
        <CardTitle>
          <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-semibold">
            {tarjeta.vendedorNombre}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{tarjeta.codigo}</code>
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {migrado ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm">
              <span className="font-semibold tabular-nums">{`${Math.round(migrado.porcentaje)} %`}</span> de su cartera ya escribió al número nuevo
              <span className="text-muted-foreground">{` (${migrado.migrados} de ${migrado.total} clientes con teléfono)`}</span>
            </p>
            <div role="progressbar" aria-valuenow={Math.round(migrado.porcentaje)} aria-valuemin={0} aria-valuemax={100} aria-label="Cartera migrada" className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, migrado.porcentaje))}%` }} />
            </div>
          </div>
        ) : null}

        {enlace === null ? (
          <Nota tono="warn">
            {tarjeta.motivoSinEnlace === "sin_canal_whatsapp"
              ? "Todavía no hay un canal de WhatsApp conectado en tu empresa, así que no podemos armar el enlace ni el QR. Conectá el canal en «Canales» y volvé."
              : "No pudimos armar el enlace de este vendedor."}
          </Nota>
        ) : (
          <>
            <Campo etiqueta="Mensaje que le llega al vendedor" ayuda="Es lo que el cliente ve escrito al abrir el enlace. Dejá el código entre paréntesis: es lo que identifica al vendedor.">
              <Textarea rows={2} maxLength={200} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </Campo>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">Enlace</span>
              <code className="rounded-lg bg-muted px-2 py-1.5 text-xs break-all">{enlace}</code>
              <div className="flex flex-wrap items-center gap-2">
                <BotonCopiar texto={enlace} etiqueta="Copiar el enlace" />
                <Button asChild variant="outline" size="sm">
                  <a href={enlace} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden />
                    Abrir el enlace
                  </a>
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">QR para el mostrador o la tarjeta</span>
              <CodigoQr enlace={enlace} etiqueta={`QR del enlace de ${tarjeta.vendedorNombre}`} />
            </div>
          </>
        )}

        {respuesta ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">Respuesta automática para el número viejo</span>
            <p className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-wrap">{respuesta}</p>
            <div>
              <BotonCopiar texto={respuesta} etiqueta="Copiar la respuesta" />
            </div>
          </div>
        ) : null}

        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-ink">Cómo cargarla en WhatsApp Business</summary>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted-foreground">
            {PASOS_WHATSAPP_BUSINESS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">Novasis Conecta no toca los números viejos: cada vendedor los configura desde su teléfono.</p>
        </details>

        <p className="text-xs text-muted-foreground">
          <Etiqueta tono="info">Fin sugerido</Etiqueta> <span className="ms-1">{`Sacá la respuesta automática el ${formatearFecha(tarjeta.finSugerido)}.`}</span>
        </p>
      </CardContent>
    </Card>
  );
}
