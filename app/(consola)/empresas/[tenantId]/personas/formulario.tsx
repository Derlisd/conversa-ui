"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button, Campo, Input, Nota, PaginaFormulario, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SeccionFormulario } from "@/components/ui";
import { altaPersona, type EstadoPersona } from "../../acciones";
import { Resultado } from "./resultado";

export function FormularioPersona({ tenantId, nombreEmpresa, empresaNueva }: { tenantId: string; nombreEmpresa: string; empresaNueva: boolean }) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoPersona, FormData>(altaPersona, {});
  // Guarda QUÉ estado ya se ocultó, para que un resultado nuevo vuelva a mostrarse.
  const [ocultado, setOcultado] = useState<EstadoPersona | null>(null);
  const resultado = estado.resultado;
  const volver = () => router.push("/empresas");

  return (
    <form action={accion}>
      <PaginaFormulario
        className="px-0 pt-0"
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
            <Select name="rol" defaultValue="ADMIN">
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
