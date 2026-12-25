"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, CajaSecreto, Nota, useRemontarAlOcultarse } from "@/components/ui";
import { leerVerifyToken, type EstadoVerifyToken } from "./acciones";

/**
 * El verify token se pide con un botón y SÓLO con un botón: cada lectura queda como una fila de
 * auditoría en la API, así que traerlo al abrir la pantalla "por las dudas" convertiría la
 * auditoría en ruido. Por eso este componente no recibe el token por props ni lo pide al
 * montarse: arranca sin saber nada, y lo que sabe después vive sólo en su estado.
 *
 * Es el ÚNICO secreto que la consola muestra de un canal (las credenciales nunca vuelven).
 */
export function VerifyToken(props: { tenantId: string; canalId: string }) {
  // Al salir de la pantalla (Activity) se remonta: el token mostrado no reaparece con «Atrás».
  const ronda = useRemontarAlOcultarse();
  return <Lector key={ronda} {...props} />;
}

function Lector({ tenantId, canalId }: { tenantId: string; canalId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoVerifyToken, FormData>(leerVerifyToken, {});
  // Guarda QUÉ estado ya se ocultó, para que pedirlo otra vez (otra lectura auditada) vuelva a mostrarlo.
  // Se apoya en que una Server Action entrega un objeto NUEVO por respuesta (se serializa), no en una intención.
  // «Ocultar» lo saca del DOM, NO de la memoria del cliente: `estado` sigue teniendo el token hasta que el
  // componente se desmonte (inherente a `useActionState`).
  const [ocultado, setOcultado] = useState<EstadoVerifyToken | null>(null);
  const visible = typeof estado.token === "string" && ocultado !== estado;

  return (
    <div className="flex flex-col gap-2">
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {visible ? (
        <CajaSecreto
          titulo="Token de verificación"
          aviso="Es lo que Meta pide pegar al verificar el webhook."
          valor={estado.token ?? ""}
          etiquetaValor="Verify token"
          etiquetaCerrar="Ocultar"
          alCerrar={() => setOcultado(estado)}
        />
      ) : (
        <form action={accion} className="flex flex-col items-start gap-1.5">
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="canal_id" value={canalId} />
          <BotonEnviar variant="outline" size="sm" disabled={pendiente}>
            {pendiente ? "Leyendo…" : "Mostrar verify token"}
          </BotonEnviar>
          <p className="text-xs text-muted-foreground">
            {estado.token === null
              ? "Este canal no tiene uno propio: en Meta se usa el general de la plataforma (META_WEBHOOK_VERIFY_TOKEN, en el servidor)."
              : "Es lo que Meta pide pegar al verificar el webhook. Cada vez que se muestra queda registrado en la auditoría."}
          </p>
        </form>
      )}
    </div>
  );
}
