"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui";

function Copiable({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[13px] font-medium">{etiqueta}</span>
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 rounded-lg border border-line bg-muted px-3 py-2 font-mono text-[12.5px] break-all select-all">{valor}</code>
        <Button type="button" variant="outline" aria-label={`Copiar ${etiqueta.toLowerCase()}`} onClick={() => navigator.clipboard.writeText(valor).then(() => setCopiado(true), () => setCopiado(false))}>
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

/** Qué pegar en la app de Meta para que nos avise los mensajes. */
export function RecibirMensajes({ url, token }: { url: string; token: string }) {
  return (
    <>
      <h2 className="font-display text-lg font-semibold">Decile a Meta dónde avisarnos</h2>
      <p className="text-muted-foreground">No pudimos hacerlo solos: Meta no lo permitió o esa aplicación ya le avisa a otro sistema. Si ya la usa otro sistema, al cambiarla ese deja de recibir.</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>
          Abrí{" "}
          <a className="font-semibold text-primary underline underline-offset-2" href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer">tu aplicación de Meta</a>{" "}
          y entrá a WhatsApp → <b>Configuración</b>.
        </li>
        <li>En «Webhook», pegá estos dos datos y tocá <b>Verificar y guardar</b>.</li>
        <li>En la lista de campos, activá <b>messages</b>.</li>
      </ol>
      <Copiable etiqueta="URL de devolución de llamada" valor={url} />
      <Copiable etiqueta="Token de verificación" valor={token} />
    </>
  );
}
