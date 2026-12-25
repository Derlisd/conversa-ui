"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { BotonEnviar, CajaSecreto, Campo, Input, Nota, SeccionFormulario, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useRemontarAlOcultarse } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { useAccionDeLaPersona } from "../persona";
import { invitarPersonaAction, type EstadoInvitacion } from "./acciones";
import { ROLES, etiquetaDeRol } from "./consulta";

/**
 * «Invitar persona»: email y rol. `action={accion}` con la Server Action DIRECTA, así que sin JavaScript es un POST real. La contraseña
 * generada (sólo si la persona es nueva) vive únicamente en el estado de este formulario: «Ya la guardé», recargar o salir de la pantalla
 * (`useRemontarAlOcultarse`) la descartan, y no hay forma de volver a verla.
 */
export function InvitarPersona({ emailInicial = "" }: { emailInicial?: string }) {
  const [ronda, setRonda] = useState(0);
  const remontada = useRemontarAlOcultarse();
  return <Formulario key={`${ronda}-${remontada}`} emailInicial={emailInicial} alCerrar={() => setRonda((r) => r + 1)} />;
}

function Formulario({ alCerrar, emailInicial }: { alCerrar: () => void; emailInicial: string }) {
  const [estado, accion] = useActionState<EstadoInvitacion, FormData>(useAccionDeLaPersona(invitarPersonaAction), {});
  const [rol, setRol] = useState("AGENTE");
  const invitada = estado.invitada;
  return (
    <div className="flex flex-col gap-4">
      {invitada?.password ? (
        <CajaSecreto
          titulo={`Persona invitada: ${invitada.email}`}
          aviso={`Entra como ${etiquetaDeRol(invitada.rol)}. Pasale esta contraseña ahora: es la única vez que se muestra.`}
          valor={invitada.password}
          etiquetaValor="Contraseña inicial"
          alCerrar={alCerrar}
        />
      ) : invitada ? (
        <div role="status">
          <Nota tono="ok">
            {invitada.email} ya tenía cuenta: quedó en tu empresa como {etiquetaDeRol(invitada.rol)} y conserva su contraseña.
            {invitada.rol !== invitada.rolPedido ? ` Pediste ${etiquetaDeRol(invitada.rolPedido)}, pero ya tenía ese otro rol en tu empresa: para cambiarlo usá «Cambiar rol» en la lista.` : ""}
          </Nota>
        </div>
      ) : null}
      <form action={accion} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-4">
        <SeccionFormulario titulo="Invitar persona" icono={<UserPlus aria-hidden />} descripcion="Le damos acceso a tu empresa con el rol que elijas.">
          {estado.error ? (
            <div className="col-span-full">
              <Nota tono="bad"><TextoDeError estado={estado} /></Nota>
            </div>
          ) : null}
          <Campo etiqueta="Email" id="equipo-email" requerido>
            <Input name="email" type="email" required autoComplete="off" defaultValue={emailInicial} />
          </Campo>
          <Campo etiqueta="Rol" ayuda="Un administrador maneja el panel y el equipo; un agente atiende las conversaciones.">
            {/* Radix crea su <select> nativo recién al hidratar: lo que viaja sale de este hidden, que ya viene en el HTML. */}
            <input type="hidden" name="rol" value={rol} />
            <Select value={rol} onValueChange={setRol}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r.valor} value={r.valor}>
                    {r.etiqueta}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <div className="col-span-full">
            <BotonEnviar enCurso="Invitando…">Invitar persona</BotonEnviar>
          </div>
        </SeccionFormulario>
      </form>
    </div>
  );
}
