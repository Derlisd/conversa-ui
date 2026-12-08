"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { BotonEnviar, CajaSecreto, Campo, Input, Nota, SeccionFormulario, useRemontarAlOcultarse } from "@/components/ui";
import { agregarOperador, type EstadoAgregarOperador } from "./acciones";

/** Agregar un operador por su email: promueve a una persona que ya existe o la crea con una contraseña que se muestra una vez. */
export function AltaOperador() {
  const ronda = useRemontarAlOcultarse();
  return <Formulario key={ronda} />;
}

function Formulario() {
  const [estado, accion] = useActionState<EstadoAgregarOperador, FormData>(agregarOperador, {});
  const [ocultado, setOcultado] = useState<EstadoAgregarOperador | null>(null);
  return (
    <form action={accion} className="flex flex-col gap-3">
      <SeccionFormulario titulo="Agregar un operador" icono={<UserPlus aria-hidden />}>
        <Campo etiqueta="Email" requerido ayuda="Si la persona ya existe se la promueve a operadora; si no, se crea con una contraseña que se muestra una sola vez.">
          <Input name="email" type="email" required autoComplete="off" defaultValue={estado.error ? (estado.email ?? "") : ""} />
        </Campo>
      </SeccionFormulario>
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {estado.ok && !estado.secreto ? (
        <div role="status">
          <Nota tono="ok">{estado.email} ya es operadora.</Nota>
        </div>
      ) : null}
      {estado.secreto && ocultado !== estado ? (
        <CajaSecreto
          titulo={`Acceso de ${estado.email}`}
          aviso="Es la única vez que se muestra: no se va a poder volver a ver. Pasásela a la persona ahora."
          valor={estado.secreto}
          etiquetaValor="Contraseña inicial"
          alCerrar={() => setOcultado(estado)}
        />
      ) : null}
      <div>
        <BotonEnviar enCurso="Agregando…">Agregar operador</BotonEnviar>
      </div>
    </form>
  );
}
