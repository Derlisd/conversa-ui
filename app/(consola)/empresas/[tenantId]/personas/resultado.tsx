"use client";

import { useState } from "react";
import type { ResultadoPersona } from "../../acciones";
import { Button, Nota } from "@/components/ui";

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
    <div className="flex flex-col gap-2">
      <Nota tono="warn">Es la única vez que se muestra: no se va a poder volver a ver. Pasásela a la persona ahora.</Nota>
      <div className="flex flex-wrap items-center gap-2">
        {/* `aria-label` sobre <code> no es ARIA ideal (rol sin nombre), pero es el contrato con DOS consumidores:
            `resultado.test.tsx` y la guarda de `scripts/capturar.mts` (que aborta si lo ve). Quitarlo los deja ciegos. */}
        <code aria-label="Contraseña inicial" className="rounded-lg border border-primary bg-canvas px-3 py-2 font-mono text-[15px] break-all text-ink select-all">
          {password}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={copiar}>
          Copiar
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={alOcultar}>
          Ya la guardé
        </Button>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {copiada === "si" ? "Copiada." : copiada === "fallo" ? "No se pudo copiar: seleccionala y copiala a mano." : ""}
      </p>
    </div>
  );
}

const MARCO = "flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-sm text-ink";
const DATO = "font-mono";

export function Resultado({ r, oculta, alOcultar }: { r: ResultadoPersona; oculta: boolean; alOcultar: () => void }) {
  if (r.creada) {
    return (
      <section className={MARCO} aria-label="Resultado">
        <h2 className="font-display text-base font-semibold">Persona nueva: {r.email}</h2>
        <p>
          Entra con el rol <b className={DATO}>{r.rol}</b>.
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
          Para cambiar el rol de alguien que ya está todavía no hay camino.
        </Nota>
      ) : null}
    </section>
  );
}
