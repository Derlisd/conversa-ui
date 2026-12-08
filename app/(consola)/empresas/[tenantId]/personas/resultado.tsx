"use client";

import type { ResultadoPersona } from "../../acciones";
import { CajaSecreto, Nota } from "@/components/ui";

/**
 * La contraseña generada se muestra UNA vez: vive sólo en el estado de este
 * componente (nunca en la URL, en `localStorage` ni en un log). Al recargar,
 * navegar, o tocar "Ya la guardé", no hay forma de volver a verla.
 */
export function Secreto({ password, alOcultar }: { password: string; alOcultar: () => void }) {
  return (
    <CajaSecreto
      titulo="Acceso de la persona"
      aviso="Es la única vez que se muestra: no se va a poder volver a ver. Pasásela a la persona ahora."
      valor={password}
      etiquetaValor="Contraseña inicial"
      alCerrar={alOcultar}
    />
  );
}

const MARCO = "flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-sm text-ink";
const DATO = "font-mono";

export function Resultado({ r, oculta, alOcultar }: { r: ResultadoPersona; oculta: boolean; alOcultar: () => void }) {
  if (r.creada || r.passwordGenerada) {
    return (
      <section className={MARCO} aria-label="Resultado">
        <h2 className="font-display text-base font-semibold">{r.creada ? "Persona nueva" : "Persona reactivada"}: {r.email}</h2>
        <p>
          {r.creada ? null : "Estaba bloqueada y vuelve a poder entrar, con una contraseña nueva. "}Entra con el rol <b className={DATO}>{r.rol}</b>.
        </p>
        {oculta ? (
          <p className="text-xs text-muted-foreground">La contraseña inicial ya se mostró y no se puede volver a ver.</p>
        ) : r.passwordGenerada ? (
          <Secreto password={r.passwordGenerada} alOcultar={alOcultar} />
        ) : (
          <Nota tono="warn">La API no devolvió una contraseña inicial.</Nota>
        )}
      </section>
    );
  }

  const distinto = r.rol !== r.rolPedido;
  return (
    <section className={MARCO} aria-label="Resultado">
      <h2 className="font-display text-base font-semibold">Esa persona ya existía: {r.email}</h2>
      <p>
        Quedó con acceso a esta empresa, con el rol <b className={DATO}>{r.rol}</b>. Su contraseña no cambió: no hay ninguna para mostrar.
      </p>
      {distinto ? (
        <Nota tono="warn">
          Pediste <span className={DATO}>{r.rolPedido}</span>, pero ya tenía <span className={DATO}>{r.rol}</span> en esta empresa y ese rol no se cambió.
          Para cambiarlo, usá «Cambiar rol» en la lista de personas de la empresa.
        </Nota>
      ) : null}
    </section>
  );
}
