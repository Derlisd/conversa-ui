"use client";

import { useActionState, type ReactNode } from "react";
import { entrar, type EstadoEntrar } from "./acciones";
import { ElegirEmpresa } from "./elegir-empresa";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";

/**
 * El primer paso. `<form action={entrar}>` con `useActionState`: sin
 * JavaScript el formulario igual se envía y el servidor devuelve la página con
 * el estado (el error, o las empresas a elegir) ya dibujado.
 */
/** `children` va dentro del formulario (los campos ocultos, ej. `volver`), también en el segundo paso. */
export function FormularioEntrar({ children }: { children?: ReactNode }) {
  const [estado, accion, pendiente] = useActionState<EstadoEntrar, FormData>(entrar, {});

  if (estado.seleccion) {
    return <ElegirEmpresa tokenSeleccion={estado.seleccion.tokenSeleccion} empresas={estado.seleccion.empresas}>{children}</ElegirEmpresa>;
  }

  return (
    <form action={accion} className="flex flex-col gap-4">
      {children}
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      <Campo etiqueta="Email" id="email">
        <Input name="email" type="email" autoComplete="username" required autoFocus defaultValue={estado.email ?? ""} />
      </Campo>
      <Campo etiqueta="Contraseña" id="password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Campo>
      <BotonEnviar disabled={pendiente} className="w-full">
        {pendiente ? "Entrando…" : "Entrar"}
      </BotonEnviar>
    </form>
  );
}
