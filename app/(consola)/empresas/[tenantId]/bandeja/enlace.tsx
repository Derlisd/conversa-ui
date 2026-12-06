"use client";

import { useActionState, useState } from "react";
import estilos from "../../empresas.module.css";
import propios from "./bandeja.module.css";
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
    <div>
      <form action={accion}>
        <button type="submit" disabled={pendiente} className={estilos.secundario}>
          {pendiente ? "Generando…" : "Generar enlace de ingreso"}
          <span className={propios.soloLector}> ({email})</span>
        </button>
      </form>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      {url ? <EnlaceUnaVez url={url} email={email} alOcultar={() => setOcultado(estado)} /> : null}
      {estado.url && !url ? <p className={estilos.ayuda}>El enlace ya se mostró y no se puede volver a ver. Generá otro si hace falta.</p> : null}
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
    <>
      <p className={estilos.advertencia}>Es de un solo uso. Mandáselo por un canal privado.</p>
      <div className={estilos.secreto}>
        {/* `aria-label` es el contrato con `enlace.test.tsx` y con el e2e: ninguno lee el valor, sólo que está o no. */}
        <code aria-label={`Enlace de ingreso de ${email}`}>{url}</code>
        <button type="button" onClick={copiar} className={estilos.secundario}>
          Copiar
        </button>
        <button type="button" onClick={alOcultar} className={estilos.secundario}>
          Ya lo mandé
        </button>
      </div>
      <p role="status" className={estilos.ayuda}>
        {copiado === "si" ? "Copiado." : copiado === "fallo" ? "No se pudo copiar: seleccionalo y copialo a mano." : ""}
      </p>
    </>
  );
}
