"use client";

import { useActionState, useState } from "react";
import { Button, Nota } from "@/components/ui";
import { leerVerifyToken, type EstadoVerifyToken } from "./acciones";

/**
 * El verify token se pide con un botón y SÓLO con un botón: cada lectura queda como una fila de
 * auditoría en la API, así que traerlo al abrir la pantalla "por las dudas" convertiría la
 * auditoría en ruido. Por eso este componente no recibe el token por props ni lo pide al
 * montarse: arranca sin saber nada, y lo que sabe después vive sólo en su estado.
 *
 * Es el ÚNICO secreto que la consola muestra de un canal (las credenciales nunca vuelven).
 */
export function VerifyToken({ tenantId, canalId }: { tenantId: string; canalId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoVerifyToken, FormData>(leerVerifyToken, {});
  // Guarda QUÉ estado ya se ocultó, para que pedirlo otra vez (otra lectura auditada) vuelva a mostrarlo.
  // Se apoya en que una Server Action entrega un objeto NUEVO por respuesta (se serializa), no en una intención.
  // «Ocultar» lo saca del DOM, NO de la memoria del cliente: `estado` sigue teniendo el token hasta que el
  // componente se desmonte (inherente a `useActionState`).
  const [ocultado, setOcultado] = useState<EstadoVerifyToken | null>(null);
  const [copiado, setCopiado] = useState<"si" | "no" | "fallo">("no");
  const visible = typeof estado.token === "string" && ocultado !== estado;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(estado.token ?? "");
      setCopiado("si");
    } catch {
      setCopiado("fallo");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {visible ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <code aria-label="Verify token" className="rounded-lg border border-primary bg-canvas px-3 py-2 font-mono text-sm break-all text-ink select-all">
              {estado.token}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={copiar}>
              Copiar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOcultado(estado);
                setCopiado("no");
              }}
            >
              Ocultar
            </Button>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {copiado === "si" ? "Copiado." : copiado === "fallo" ? "No se pudo copiar: seleccionalo y copialo a mano." : ""}
          </p>
        </>
      ) : (
        <form action={accion} className="flex flex-col items-start gap-1.5">
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="canal_id" value={canalId} />
          <Button type="submit" variant="outline" size="sm" disabled={pendiente}>
            {pendiente ? "Leyendo…" : "Mostrar verify token"}
          </Button>
          <p className="text-xs text-muted-foreground">
            {estado.token === null
              ? "Este canal no tiene verify token."
              : "Es lo que Meta pide pegar al verificar el webhook. Cada vez que se muestra queda registrado en la auditoría."}
          </p>
        </form>
      )}
    </div>
  );
}
