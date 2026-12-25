"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import type { EstadoAccion } from "@/lib/formulario";
import type { Ausencia, PersonaOpcion } from "@/lib/ruteo-tipos";
import { diaEnParaguay } from "@/lib/ruteo-fechas";
import { SelectorPersona } from "../selector-persona";

type Accion = (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;

const dia = diaEnParaguay;

/**
 * Alta y edición de una ausencia. `personas` es la lista del ADMIN; para un AGENTE es `null`: no hay selector de otra persona (la
 * ausencia es siempre la suya) ni de respaldo (la API no le deja listar a las demás), y el respaldo se carga con el ADMIN.
 */
export function FormularioAusencia({ ausencia, personas, totalPersonas = personas?.length ?? 0, accion, alTerminar }: { ausencia?: Ausencia; personas: PersonaOpcion[] | null; totalPersonas?: number; accion: Accion; alTerminar?: () => void }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(async (previo, datos) => {
    const r = await accion(previo, datos);
    if (r.hecho) alTerminar?.();
    return r;
  }, {});
  return (
    <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-4">
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
      {personas && !ausencia ? (
        <Campo etiqueta="Persona" requerido>
          <SelectorPersona name="usuario_id" valor="" personas={personas} total={totalPersonas} vacio="Elegir persona…" />
        </Campo>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Desde el día" requerido>
          <Input name="desde" type="date" defaultValue={ausencia ? dia(ausencia.desde) : ""} />
        </Campo>
        <Campo etiqueta="Hasta el día (inclusive)" requerido>
          <Input name="hasta" type="date" defaultValue={ausencia ? dia(ausencia.hasta) : ""} />
        </Campo>
      </div>
      <Campo etiqueta="Motivo" ayuda="Opcional: vacaciones, licencia, curso…">
        <Input name="motivo" maxLength={200} defaultValue={ausencia?.motivo ?? ""} />
      </Campo>
      {personas ? (
        <Campo etiqueta="Quién lo cubre" ayuda="Opcional. Si no elegís a nadie, se aplica el respaldo del vendedor o el equipo del área.">
          <SelectorPersona name="respaldo_usuario_id" valor={ausencia?.respaldo_usuario_id ?? ""} nombreActual={ausencia?.respaldo_email ?? undefined} personas={personas} total={totalPersonas} vacio="Nadie en particular" />
        </Campo>
      ) : null}
      <div>
        <BotonEnviar enCurso="Guardando…">{ausencia ? "Guardar" : "Cargar ausencia"}</BotonEnviar>
      </div>
    </form>
  );
}
