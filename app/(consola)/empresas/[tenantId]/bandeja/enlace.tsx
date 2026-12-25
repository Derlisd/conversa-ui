"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, CajaSecreto, Nota, useRemontarAlOcultarse } from "@/components/ui";
import { generarEnlaceAction, type EstadoEnlace } from "./acciones";

/**
 * Botón "Generar enlace de ingreso" de UN administrador. El enlace se muestra UNA vez y vive sólo en el estado de este
 * componente (nunca en la URL, `localStorage` ni un log); "Ya lo mandé" lo oculta y no hay forma de volver a verlo.
 * Los ids van atados a la acción con `bind`.
 */
export function GenerarEnlace(props: { tenantId: string; usuarioId: string; email: string }) {
  // Al salir de la pantalla (Activity) se remonta: el enlace mostrado no reaparece con «Atrás».
  const ronda = useRemontarAlOcultarse();
  return <Generador key={ronda} {...props} />;
}

function Generador({ tenantId, usuarioId, email }: { tenantId: string; usuarioId: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoEnlace, FormData>(generarEnlaceAction.bind(null, tenantId, usuarioId), {});
  // Guarda QUÉ estado ya se ocultó, para que un enlace nuevo vuelva a mostrarse.
  const [ocultado, setOcultado] = useState<EstadoEnlace | null>(null);
  const url = ocultado === estado ? undefined : estado.url;
  return (
    <div className="flex flex-col gap-2">
      <form action={accion}>
        <BotonEnviar variant="outline" size="sm" disabled={pendiente}>
          {pendiente ? "Generando…" : "Generar enlace de ingreso"}
          <span className="sr-only"> ({email})</span>
        </BotonEnviar>
      </form>
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {url ? <EnlaceUnaVez url={url} email={email} alOcultar={() => setOcultado(estado)} /> : null}
      {estado.url && !url ? <p className="text-xs text-muted-foreground">El enlace ya se mostró y no se puede volver a ver. Generá otro si hace falta.</p> : null}
    </div>
  );
}

export function EnlaceUnaVez({ url, email, alOcultar }: { url: string; email: string; alOcultar: () => void }) {
  return (
    <CajaSecreto
      titulo="Enlace de ingreso"
      aviso="Es de un solo uso. Mandáselo por un canal privado."
      valor={url}
      etiquetaValor={`Enlace de ingreso de ${email}`}
      etiquetaCerrar="Ya lo mandé"
      alCerrar={alOcultar}
    />
  );
}
