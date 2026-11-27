"use client";

import { useActionState } from "react";
import { entrar, type EstadoEntrar } from "./acciones";
import { ElegirEmpresa } from "./elegir-empresa";
import estilos from "./entrar.module.css";

/**
 * El primer paso. `<form action={entrar}>` con `useActionState`: sin
 * JavaScript el formulario igual se envía y el servidor devuelve la página con
 * el estado (el error, o las empresas a elegir) ya dibujado.
 */
export function FormularioEntrar() {
  const [estado, accion, pendiente] = useActionState<EstadoEntrar, FormData>(entrar, {});

  if (estado.seleccion) {
    return <ElegirEmpresa tokenSeleccion={estado.seleccion.tokenSeleccion} empresas={estado.seleccion.empresas} />;
  }

  return (
    <form action={accion}>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          defaultValue={estado.email ?? ""}
          className={estilos.entrada}
        />
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="password">
          Contraseña
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={estilos.entrada} />
      </div>
      <button type="submit" disabled={pendiente} className={estilos.boton}>
        {pendiente ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
