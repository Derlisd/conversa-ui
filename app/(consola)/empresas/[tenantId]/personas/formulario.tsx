"use client";

import { useActionState, useState } from "react";
import { altaPersona, type EstadoPersona, type ResultadoPersona } from "../../acciones";
import estilos from "../../empresas.module.css";

/**
 * La contraseña generada se muestra UNA vez: vive sólo en el estado de este
 * componente (nunca en la URL, en `localStorage` ni en un log). Al recargar,
 * navegar, o tocar "Ya la guardé", no hay forma de volver a verla.
 */
function Secreto({ password, alOcultar }: { password: string; alOcultar: () => void }) {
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

function Resultado({ r, oculta, alOcultar }: { r: ResultadoPersona; oculta: boolean; alOcultar: () => void }) {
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

export function FormularioPersona({ tenantId }: { tenantId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoPersona, FormData>(altaPersona, {});
  // Guarda QUÉ estado ya se ocultó, para que un resultado nuevo vuelva a mostrarse.
  const [ocultado, setOcultado] = useState<EstadoPersona | null>(null);
  const resultado = estado.resultado;

  return (
    <>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      {resultado ? <Resultado r={resultado} oculta={ocultado === estado} alOcultar={() => setOcultado(estado)} /> : null}
      <form action={accion} className={estilos.formulario}>
        <input type="hidden" name="tenant_id" value={tenantId} />
        <div className={estilos.campo}>
          <label className={estilos.etiqueta} htmlFor="email">
            Email
          </label>
          <input id="email" name="email" type="email" required autoComplete="off" defaultValue={estado.email ?? ""} className={estilos.entrada} />
        </div>
        <div className={estilos.campo}>
          <label className={estilos.etiqueta} htmlFor="rol">
            Rol
          </label>
          <select id="rol" name="rol" defaultValue="ADMIN" aria-describedby="ayuda-rol" className={`${estilos.entrada} ${estilos.datos}`}>
            <option value="ADMIN">ADMIN</option>
            <option value="AGENTE">AGENTE</option>
          </select>
          <p id="ayuda-rol" className={estilos.ayuda}>
            Sólo cuenta si la persona todavía no estaba en esta empresa. Cambiar el rol de alguien que ya está no se puede desde acá.
          </p>
        </div>
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Dando de alta…" : "Dar de alta a la persona"}
        </button>
      </form>
    </>
  );
}
