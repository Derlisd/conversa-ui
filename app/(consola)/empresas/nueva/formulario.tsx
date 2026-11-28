"use client";

import { useActionState } from "react";
import { crearEmpresa, type EstadoEmpresa } from "../acciones";
import estilos from "../empresas.module.css";

/** `<form action>` con `useActionState`: sin JavaScript el formulario igual se envía. */
export function FormularioEmpresa() {
  const [estado, accion, pendiente] = useActionState<EstadoEmpresa, FormData>(crearEmpresa, {});

  return (
    <form action={accion} className={estilos.formulario}>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="nombre">
          Nombre
        </label>
        <input id="nombre" name="nombre" required autoFocus defaultValue={estado.valores?.nombre ?? ""} className={estilos.entrada} />
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="slug">
          Slug
        </label>
        <input
          id="slug"
          name="slug"
          required
          pattern="[a-z0-9\-]+"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={estado.valores?.slug ?? ""}
          aria-describedby="ayuda-slug"
          className={`${estilos.entrada} ${estilos.datos}`}
        />
        <p id="ayuda-slug" className={estilos.ayuda}>
          Minúsculas, números y guiones. Es lo que la persona ve al elegir empresa al entrar.
        </p>
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="ruc">
          RUC (opcional)
        </label>
        <input
          id="ruc"
          name="ruc"
          maxLength={32}
          spellCheck={false}
          defaultValue={estado.valores?.ruc ?? ""}
          className={`${estilos.entrada} ${estilos.datos}`}
        />
      </div>
      <button type="submit" disabled={pendiente} className={estilos.primario}>
        {pendiente ? "Dando de alta…" : "Dar de alta la empresa"}
      </button>
    </form>
  );
}
