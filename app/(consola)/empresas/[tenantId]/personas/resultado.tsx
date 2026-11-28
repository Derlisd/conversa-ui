"use client";

import { useState } from "react";
import type { ResultadoPersona } from "../../acciones";
import estilos from "../../empresas.module.css";

/**
 * La contraseña generada se muestra UNA vez: vive sólo en el estado de este
 * componente (nunca en la URL, en `localStorage` ni en un log). Al recargar,
 * navegar, o tocar "Ya la guardé", no hay forma de volver a verla.
 */
export function Secreto({ password, alOcultar }: { password: string; alOcultar: () => void }) {
  const [copiada, setCopiada] = useState<"si" | "no" | "fallo">("no");

  async function copiar() {
    try {
      await navigator.clipboard.writeText(password);
      setCopiada("si");
    } catch {
      setCopiada("fallo");
    }
  }

  return (
    <>
      <p className={estilos.advertencia}>Es la única vez que se muestra: no se va a poder volver a ver. Pasásela a la persona ahora.</p>
      <div className={estilos.secreto}>
        {/* `aria-label` sobre <code> no es ARIA ideal (rol sin nombre), pero es el contrato con DOS consumidores:
            `resultado.test.tsx` y la guarda de `scripts/capturar.mts` (que aborta si lo ve). Quitarlo los deja ciegos. */}
        <code aria-label="Contraseña inicial">{password}</code>
        <button type="button" onClick={copiar} className={estilos.secundario}>
          Copiar
        </button>
        <button type="button" onClick={alOcultar} className={estilos.secundario}>
          Ya la guardé
        </button>
      </div>
      <p role="status" className={estilos.ayuda}>
        {copiada === "si" ? "Copiada." : copiada === "fallo" ? "No se pudo copiar: seleccionala y copiala a mano." : ""}
      </p>
    </>
  );
}

export function Resultado({ r, oculta, alOcultar }: { r: ResultadoPersona; oculta: boolean; alOcultar: () => void }) {
  if (r.creada) {
    return (
      <section className={estilos.resultado} aria-label="Resultado">
        <h2>Persona nueva: {r.email}</h2>
        <p>
          Entra con el rol <b className={estilos.datos}>{r.rol}</b>.
        </p>
        {oculta ? (
          <p className={estilos.ayuda}>La contraseña inicial ya se mostró y no se puede volver a ver.</p>
        ) : r.passwordGenerada ? (
          <Secreto password={r.passwordGenerada} alOcultar={alOcultar} />
        ) : (
          <p className={estilos.advertencia}>La API no devolvió una contraseña inicial.</p>
        )}
      </section>
    );
  }

  const distinto = r.rol !== r.rolPedido;
  return (
    <section className={estilos.resultado} aria-label="Resultado">
      <h2>Esa persona ya existía: {r.email}</h2>
      <p>
        Quedó con acceso a esta empresa, con el rol <b className={estilos.datos}>{r.rol}</b>. Su contraseña no cambió: no hay ninguna para mostrar.
      </p>
      {distinto ? (
        <p className={estilos.advertencia}>
          Pediste <span className={estilos.datos}>{r.rolPedido}</span>, pero ya tenía <span className={estilos.datos}>{r.rol}</span> en esta empresa y ese rol no se cambió.
          Para cambiar el rol de alguien que ya está todavía no hay camino.
        </p>
      ) : null}
    </section>
  );
}

