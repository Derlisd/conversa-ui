"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Building2 } from "lucide-react";
import { BotonEnviar, Button, Campo, Input, Nota, PaginaFormulario, SeccionFormulario } from "@/components/ui";
import { editarEmpresa, type EstadoEditarEmpresa } from "../acciones";

type Props = { tenantId: string; nombre: string; slug: string; ruc: string | null };

/** El slug se muestra y no se edita: lo usan URLs, subdominios y Chatwoot. */
export function FormularioEditar({ tenantId, nombre, slug, ruc }: Props) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoEditarEmpresa, FormData>(editarEmpresa.bind(null, tenantId), {});
  const volver = () => router.push(`/empresas/${tenantId}`);

  return (
    <form action={accion}>
      <PaginaFormulario
        eyebrow="Empresas"
        titulo="Editar empresa"
        descripcion={<b>{nombre}</b>}
        etiquetaVolver="Volver a la empresa"
        onVolver={volver}
        acciones={
          <>
            <Button type="button" variant="outline" onClick={volver}>
              Cancelar
            </Button>
            <BotonEnviar disabled={pendiente}>
              {pendiente ? "Guardando…" : "Guardar cambios"}
            </BotonEnviar>
          </>
        }
      >
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        <SeccionFormulario titulo="Datos de la empresa" icono={<Building2 aria-hidden />}>
          <Campo etiqueta="Nombre" requerido>
            <Input name="nombre" required autoFocus defaultValue={estado.valores?.nombre ?? nombre} />
          </Campo>
          <Campo etiqueta="Slug" ayuda="No se puede cambiar: lo usan las direcciones y las integraciones de la empresa.">
            <Input value={slug} readOnly disabled className="font-mono" />
          </Campo>
          <Campo etiqueta="RUC (opcional)">
            <Input name="ruc" maxLength={32} spellCheck={false} defaultValue={estado.valores?.ruc ?? ruc ?? ""} className="font-mono" />
          </Campo>
        </SeccionFormulario>
      </PaginaFormulario>
    </form>
  );
}
