"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Building2 } from "lucide-react";
import { Button, Campo, Input, Nota, PaginaFormulario, SeccionFormulario } from "@/components/ui";
import { crearEmpresa, type EstadoEmpresa } from "../acciones";

/** `<form action>` con `useActionState`: sin JavaScript el formulario igual se envía. */
export function FormularioEmpresa() {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoEmpresa, FormData>(crearEmpresa, {});

  return (
    <form action={accion}>
      <PaginaFormulario
        className="px-0 pt-0"
        eyebrow="Empresas"
        titulo="Nueva empresa"
        descripcion="Después vas a poder dar de alta a su primera persona."
        etiquetaVolver="Volver a Empresas"
        onVolver={() => router.push("/empresas")}
        acciones={
          <>
            <Button type="button" variant="outline" onClick={() => router.push("/empresas")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pendiente}>
              {pendiente ? "Dando de alta…" : "Dar de alta la empresa"}
            </Button>
          </>
        }
      >
        {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
        <SeccionFormulario titulo="Datos de la empresa" icono={<Building2 aria-hidden />}>
          <Campo etiqueta="Nombre" requerido>
            <Input name="nombre" required autoFocus defaultValue={estado.valores?.nombre ?? ""} />
          </Campo>
          <Campo etiqueta="Slug" requerido ayuda="Minúsculas, números y guiones. Es lo que la persona ve al elegir empresa al entrar.">
            <Input
              name="slug"
              required
              pattern="[a-z0-9\-]+"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={estado.valores?.slug ?? ""}
              className="font-mono"
            />
          </Campo>
          <Campo etiqueta="RUC (opcional)">
            <Input name="ruc" maxLength={32} spellCheck={false} defaultValue={estado.valores?.ruc ?? ""} className="font-mono" />
          </Campo>
        </SeccionFormulario>
      </PaginaFormulario>
    </form>
  );
}
