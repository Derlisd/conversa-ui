"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui";
import { AccionConDialogo } from "../../accion-con-dialogo";
import { reactivarEmpresa, suspenderEmpresa } from "./acciones";

/** Las acciones de la cabecera de la ficha: Editar y Suspender (con motivo) o Reactivar. */
export function AccionesEmpresa({ tenantId, nombre, suspendida }: { tenantId: string; nombre: string; suspendida: boolean }) {
  return (
    <>
      <Button asChild variant="outline">
        <Link href={`/empresas/${tenantId}/editar`}>
          <Pencil aria-hidden />
          Editar
        </Link>
      </Button>
      {suspendida ? (
        <AccionConDialogo
          accion={reactivarEmpresa.bind(null, tenantId)}
          boton="Reactivar"
          variante="default"
          titulo="Reactivar la empresa"
          mensaje={<>Las personas de {nombre} vuelven a poder entrar y sus canales vuelven a funcionar.</>}
          confirmar="Reactivar la empresa"
          enCurso="Reactivando…"
        />
      ) : (
        <AccionConDialogo
          accion={suspenderEmpresa.bind(null, tenantId)}
          boton="Suspender"
          destructivo
          motivo
          titulo="Suspender la empresa"
          mensaje={<>Las personas de {nombre} dejan de poder entrar hasta que la reactives. No se borra nada.</>}
          confirmar="Suspender la empresa"
          enCurso="Suspendiendo…"
        />
      )}
    </>
  );
}
