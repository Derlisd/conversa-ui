"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Input, Nota, Textarea } from "@/components/ui";
import type { EstadoAccion } from "@/lib/formulario";
import type { Equipo, PersonaOpcion } from "@/lib/ruteo-tipos";
import { Casilla } from "../campos";

type Accion = (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;

/** Alta (sin `equipo`: pide la clave) y edición (la clave no cambia) de un equipo. Los miembros reemplazan la lista. */
export function FormularioEquipo({ equipo, personas, accion, alTerminar }: { equipo?: Equipo; personas: PersonaOpcion[]; accion: Accion; alTerminar?: () => void }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(async (previo, datos) => {
    const r = await accion(previo, datos);
    if (r.hecho) alTerminar?.();
    return r;
  }, {});
  const miembros = new Set(equipo?.miembros.map((m) => m.usuario_id));
  return (
    <form action={enviar} className="flex flex-col gap-4">
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {equipo ? null : (
        <Campo etiqueta="Clave" requerido ayuda="Es el nombre corto que usa el bot para mandar acá (por ejemplo, cobranzas). No se puede cambiar después.">
          <Input name="clave" autoComplete="off" maxLength={24} placeholder="cobranzas" />
        </Campo>
      )}
      <Campo etiqueta="Nombre" requerido>
        <Input name="nombre" maxLength={60} defaultValue={equipo?.nombre ?? ""} placeholder="Cobranzas" />
      </Campo>
      <Campo etiqueta="Qué atiende (para el bot)" ayuda="Una frase para que el bot sepa cuándo derivar acá. Hasta 300 caracteres.">
        <Textarea name="descripcion_bot" rows={2} maxLength={300} defaultValue={equipo?.descripcion_bot ?? ""} />
      </Campo>
      <Casilla nombre="ignora_duenio" defecto={equipo?.ignora_duenio ?? false} etiqueta="Ignora al dueño del cliente" ayuda="Las conversaciones de esta área van siempre a este equipo, aunque el cliente tenga un vendedor." />
      <Casilla nombre="activo" defecto={equipo?.activo ?? true} etiqueta="Activo" />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium text-ink">Miembros</legend>
        <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto rounded-lg border border-line p-2">
          {personas.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay personas en la empresa.</p> : null}
          {personas.map((p) => (
            <label key={p.usuario_id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="miembros" value={p.usuario_id} defaultChecked={miembros.has(p.usuario_id)} className="size-4 accent-[var(--primary)]" />
              <span className="break-all">{p.email}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <BotonEnviar enCurso="Guardando…">{equipo ? "Guardar" : "Crear equipo"}</BotonEnviar>
      </div>
    </form>
  );
}
