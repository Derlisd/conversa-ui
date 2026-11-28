"use client";

import { useActionState, useState } from "react";
import { altaPersona, type EstadoPersona } from "../../acciones";
import estilos from "../../empresas.module.css";
import { Resultado } from "./resultado";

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
