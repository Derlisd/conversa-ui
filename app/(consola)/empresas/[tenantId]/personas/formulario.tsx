"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button, Campo, useRemontarAlOcultarse, Input, Nota, PaginaFormulario, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SeccionFormulario } from "@/components/ui";
import { altaPersona, type EstadoPersona } from "../../acciones";
import { Resultado } from "./resultado";

type Props = { tenantId: string; nombreEmpresa: string; empresaNueva: boolean };

/** Al salir de la pantalla (Activity) se remonta el formulario: la contraseña mostrada una vez no reaparece con «Atrás». */
export function FormularioPersona(props: Props) {
  const ronda = useRemontarAlOcultarse();
  return <Formulario key={ronda} {...props} />;
}

function Formulario({ tenantId, nombreEmpresa, empresaNueva }: Props) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoPersona, FormData>(altaPersona, {});
  // Guarda QUÉ estado ya se ocultó, para que un resultado nuevo vuelva a mostrarse.
  const [ocultado, setOcultado] = useState<EstadoPersona | null>(null);
  const resultado = estado.resultado;
  const [rol, setRol] = useState("ADMIN");
  const volver = () => router.push("/empresas");

  return (
    <form action={accion}>
      <PaginaFormulario
        eyebrow="Empresas"
        titulo="Dar de alta una persona"
        descripcion={
          <>
            en <b>{nombreEmpresa}</b>
          </>
        }
        etiquetaVolver="Volver a Empresas"
        onVolver={volver}
        acciones={
          <>
            <Button type="button" variant="outline" onClick={volver}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pendiente}>
              {pendiente ? "Dando de alta…" : "Dar de alta a la persona"}
            </Button>
          </>
        }
      >
        {empresaNueva ? (
          <div role="status">
            <Nota tono="ok">Empresa dada de alta. Falta su primera persona.</Nota>
          </div>
        ) : null}
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        {resultado ? <Resultado r={resultado} oculta={ocultado === estado} alOcultar={() => setOcultado(estado)} /> : null}
        <input type="hidden" name="tenant_id" value={tenantId} />
        <SeccionFormulario titulo="La persona" icono={<UserPlus aria-hidden />}>
          <Campo etiqueta="Email" requerido>
            <Input name="email" type="email" required autoComplete="off" defaultValue={estado.email ?? ""} />
          </Campo>
          <Campo etiqueta="Rol" ayuda="Sólo cuenta si la persona todavía no estaba en esta empresa. Cambiar el rol de alguien que ya está no se puede desde acá.">
            {/* Radix crea su <select> nativo recién al hidratar: lo que viaja sale de este hidden, que ya viene en el HTML. */}
            <input type="hidden" name="rol" value={rol} />
            <Select value={rol} onValueChange={setRol}>
              <SelectTrigger className="w-full font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN">ADMIN</SelectItem>
                <SelectItem value="AGENTE">AGENTE</SelectItem>
              </SelectContent>
            </Select>
          </Campo>
        </SeccionFormulario>
      </PaginaFormulario>
    </form>
  );
}
