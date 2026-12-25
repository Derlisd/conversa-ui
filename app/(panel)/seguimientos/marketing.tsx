"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Nota, Textarea } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { useAccionDeLaPersona } from "../persona";
import { registrarMarketingAction, type EstadoMarketing } from "./acciones";

const OPCIONES = [
  { valor: "OTORGADO", etiqueta: "Aceptó recibir recordatorios", ayuda: "Por ejemplo, lo dijo en el local o por otro medio." },
  { valor: "REVOCADO", etiqueta: "Ya no acepta recibir recordatorios", ayuda: "Se le pueden seguir mandando mensajes dentro de las 24 horas, pero no plantillas de marketing." },
  { valor: "BAJA", etiqueta: "Pidió no recibir más mensajes", ayuda: "Cancelamos todos sus recordatorios programados y no se le escribe más." },
] as const;

function Formulario({ contactoId }: { contactoId: string }) {
  const [estado, enviar] = useActionState<EstadoMarketing, FormData>(useAccionDeLaPersona(registrarMarketingAction, contactoId), {});
  return (
    <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-3">
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
      {estado.hecho ? (
        <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-ink">Qué querés registrar</legend>
        {OPCIONES.map((o) => (
          <label key={o.valor} className="flex items-start gap-2 text-sm">
            <input type="radio" name="accion" value={o.valor} required className="mt-1" />
            <span>
              {o.etiqueta}
              <span className="block text-xs text-muted-foreground">{o.ayuda}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Campo etiqueta="Nota" requerido ayuda="De 5 a 200 caracteres. Queda guardada junto al registro.">
        <Textarea name="nota" required minLength={5} maxLength={200} rows={2} />
      </Campo>
      <div>
        <BotonEnviar enCurso="Guardando…">Registrar</BotonEnviar>
      </div>
    </form>
  );
}

/** Antes de hidratar: el mismo formulario en un `<details>` (un POST real a la acción). */
export function PermisoSinJs({ contactoId }: { contactoId: string }) {
  return (
    <details className="text-left whitespace-normal">
      <summary className="cursor-pointer text-sm font-medium text-ink">Permiso y bajas</summary>
      <div className="mt-2">
        <Formulario contactoId={contactoId} />
      </div>
    </details>
  );
}

/**
 * El diálogo de «Permiso y bajas». Lo tiene la tabla (no la fila): al registrar una baja la fila puede salir de la lista
 * (los recordatorios del contacto se cancelan) y el diálogo tiene que seguir ahí para decir que se hizo.
 */
export function DialogoDePermiso({ contacto, abierto, alCambiar, alCerrarFoco }: { contacto: { id: string; nombre: string } | null; abierto: boolean; alCambiar: (abierto: boolean) => void; alCerrarFoco?: (e: Event) => void }) {
  return (
    <Dialog open={abierto} onOpenChange={alCambiar}>
      <DialogContent onCloseAutoFocus={alCerrarFoco}>
        <DialogHeader>
          <DialogTitle>{contacto ? `Permiso y bajas de ${contacto.nombre}` : "Permiso y bajas"}</DialogTitle>
          <DialogDescription>Registrá lo que el cliente te dijo. La baja vale para toda tu empresa.</DialogDescription>
        </DialogHeader>
        {abierto && contacto ? <Formulario key={contacto.id} contactoId={contacto.id} /> : null}
      </DialogContent>
    </Dialog>
  );
}
