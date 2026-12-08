"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import type { EstadoAccion } from "@/lib/formulario";
import type { Ausencia, PersonaOpcion } from "@/lib/ruteo-tipos";
import { Seleccion } from "../campos";

type Accion = (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;

const dia = (iso: string) => iso.slice(0, 10);

/**
 * Alta y edición de una ausencia. `personas` es la lista del ADMIN; para un AGENTE es `null`: no hay selector de otra persona (la
 * ausencia es siempre la suya) ni de respaldo (la API no le deja listar a las demás), y el respaldo se carga con el ADMIN.
 */
export function FormularioAusencia({ ausencia, personas, accion, alTerminar }: { ausencia?: Ausencia; personas: PersonaOpcion[] | null; accion: Accion; alTerminar?: () => void }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(async (previo, datos) => {
    const r = await accion(previo, datos);
    if (r.hecho) alTerminar?.();
    return r;
  }, {});
  return (
    <form action={enviar} className="flex flex-col gap-4">
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {personas && !ausencia ? (
        <Campo etiqueta="Persona" requerido>
          <Seleccion name="usuario_id" defaultValue="">
            <option value="" disabled>
              Elegir persona…
            </option>
            {personas.map((p) => (
              <option key={p.usuario_id} value={p.usuario_id}>
                {p.email}
              </option>
            ))}
          </Seleccion>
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
          <Seleccion name="respaldo_usuario_id" defaultValue={ausencia?.respaldo_usuario_id ?? ""}>
            <option value="">Nadie en particular</option>
            {personas.map((p) => (
              <option key={p.usuario_id} value={p.usuario_id}>
                {p.email}
              </option>
            ))}
          </Seleccion>
        </Campo>
      ) : null}
      <div>
        <BotonEnviar enCurso="Guardando…">{ausencia ? "Guardar" : "Cargar ausencia"}</BotonEnviar>
      </div>
    </form>
  );
}
