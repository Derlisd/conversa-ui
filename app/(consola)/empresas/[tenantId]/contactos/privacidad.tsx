"use client";

import { useCallback, useState } from "react";
import { AccionConDialogo } from "../../../accion-con-dialogo";
import { Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import { UUID } from "@/lib/formulario";
import type { EstadoAccion } from "../../../accion";
import { suprimirContacto } from "./acciones";

export const TEXTO_SUPRIMIR = "Se borran los resúmenes y transcripciones de este contacto en Conecta y en Novasis. El lead del CRM no se borra.";

/** Exportar y suprimir los datos de un contacto por su id. No hay buscador de contactos en la consola: el id sale de la ficha del contacto. */
export function PrivacidadContacto({ tenantId }: { tenantId: string }) {
  const [contacto, setContacto] = useState("");
  const id = contacto.trim();
  const valido = UUID.test(id);
  const suprimir = useCallback((previo: EstadoAccion, formData: FormData) => suprimirContacto(tenantId, id, previo, formData), [tenantId, id]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacidad de un contacto</CardTitle>
        <CardDescription>Descargar o borrar lo que Conecta guarda de una persona para el CRM (resúmenes y transcripciones).</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Campo etiqueta="Id del contacto" ayuda="El identificador del contacto (formato 8-4-4-4-12).">
          <Input type="text" value={contacto} onChange={(e) => setContacto(e.target.value)} autoComplete="off" spellCheck={false} />
        </Campo>
        <div className="flex flex-wrap items-center gap-3">
          {valido ? (
            <a className="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium text-ink hover:bg-surface-2" href={`/empresas/${tenantId}/contactos/${id}/exportar`} download>
              Exportar datos
            </a>
          ) : null}
          {valido ? (
            <AccionConDialogo accion={suprimir} boton="Suprimir datos" titulo="Suprimir los datos del contacto" mensaje={TEXTO_SUPRIMIR} confirmar="Suprimir" enCurso="Suprimiendo…" destructivo variante="destructive" />
          ) : (
            <p className="text-sm text-muted-foreground">Pegá un id válido para exportar o suprimir.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
