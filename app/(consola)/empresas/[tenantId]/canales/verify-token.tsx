"use client";

import { useActionState, useState } from "react";
import { leerVerifyToken, type EstadoVerifyToken } from "./acciones";
import estilos from "../../empresas.module.css";
import propios from "./canales.module.css";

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
    <div>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      {visible ? (
        <>
          <div className={propios.token}>
            <code aria-label="Verify token">{estado.token}</code>
            <button type="button" onClick={copiar} className={estilos.secundario}>
              Copiar
            </button>
            <button
              type="button"
              onClick={() => {
                setOcultado(estado);
                setCopiado("no");
              }}
              className={estilos.secundario}
            >
              Ocultar
            </button>
          </div>
          <p role="status" className={estilos.ayuda}>
            {copiado === "si" ? "Copiado." : copiado === "fallo" ? "No se pudo copiar: seleccionalo y copialo a mano." : ""}
          </p>
        </>
      ) : (
        <form action={accion}>
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="canal_id" value={canalId} />
          <button type="submit" disabled={pendiente} className={estilos.secundario}>
            {pendiente ? "Leyendo…" : "Mostrar verify token"}
          </button>
          <p className={estilos.ayuda}>
            {estado.token === null
              ? "Este canal no tiene verify token."
              : "Es lo que Meta pide pegar al verificar el webhook. Cada vez que se muestra queda registrado en la auditoría."}
          </p>
        </form>
      )}
    </div>
  );
}
