"use client";

import { useActionState, useState } from "react";
import { Button, Nota } from "@/components/ui";
import { generarEnlaceAction, type EstadoEnlace } from "./acciones";

/**
 * Botón "Generar enlace de ingreso" de UN administrador. El enlace se muestra UNA vez y vive sólo en el estado de este
 * componente (nunca en la URL, `localStorage` ni un log); "Ya lo mandé" lo oculta y no hay forma de volver a verlo.
 * Los ids van atados a la acción con `bind`.
 */
export function GenerarEnlace({ tenantId, usuarioId, email }: { tenantId: string; usuarioId: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoEnlace, FormData>(generarEnlaceAction.bind(null, tenantId, usuarioId), {});
  // Guarda QUÉ estado ya se ocultó, para que un enlace nuevo vuelva a mostrarse.
  const [ocultado, setOcultado] = useState<EstadoEnlace | null>(null);
  const url = ocultado === estado ? undefined : estado.url;
  return (
    <div className="flex flex-col gap-2">
      <form action={accion}>
        <Button type="submit" variant="outline" size="sm" disabled={pendiente}>
          {pendiente ? "Generando…" : "Generar enlace de ingreso"}
          <span className="sr-only"> ({email})</span>
        </Button>
      </form>
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {url ? <EnlaceUnaVez url={url} email={email} alOcultar={() => setOcultado(estado)} /> : null}
      {estado.url && !url ? <p className="text-xs text-muted-foreground">El enlace ya se mostró y no se puede volver a ver. Generá otro si hace falta.</p> : null}
    </div>
  );
}

export function EnlaceUnaVez({ url, email, alOcultar }: { url: string; email: string; alOcultar: () => void }) {
  const [copiado, setCopiado] = useState<"si" | "no" | "fallo">("no");

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado("si");
    } catch {
      setCopiado("fallo");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Nota tono="warn">Es de un solo uso. Mandáselo por un canal privado.</Nota>
      <div className="flex flex-wrap items-center gap-2">
        {/* `aria-label` es el contrato con `enlace.test.tsx` y con el e2e: ninguno lee el valor, sólo que está o no. */}
        <code aria-label={`Enlace de ingreso de ${email}`} className="rounded-lg border border-primary bg-canvas px-3 py-2 font-mono text-sm break-all text-ink select-all">
          {url}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={copiar}>
          Copiar
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={alOcultar}>
          Ya lo mandé
        </Button>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {copiado === "si" ? "Copiado." : copiado === "fallo" ? "No se pudo copiar: seleccionalo y copialo a mano." : ""}
      </p>
    </div>
  );
}
