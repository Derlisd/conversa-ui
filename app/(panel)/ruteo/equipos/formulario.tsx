"use client";

import { useActionState, useState, useTransition } from "react";
import { BotonEnviar, Button, Campo, Input, Nota, Textarea } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import type { EstadoAccion } from "@/lib/formulario";
import type { Equipo, PersonaOpcion } from "@/lib/ruteo-tipos";
import { usePersona } from "../../persona";
import { buscarPersonasAction } from "../acciones";
import { Casilla } from "../campos";

type Accion = (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;

/** Alta (sin `equipo`: pide la clave) y edición (la clave no cambia) de un equipo. Los miembros reemplazan la lista. */
export function FormularioEquipo({ equipo, personas, totalPersonas = personas.length, accion, alTerminar }: { equipo?: Equipo; personas: PersonaOpcion[]; totalPersonas?: number; accion: Accion; alTerminar?: () => void }) {
  const persona = usePersona();
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(async (previo, datos) => {
    const r = await accion(previo, datos);
    if (r.hecho) alTerminar?.();
    return r;
  }, {});
  const miembros = new Set(equipo?.miembros.map((m) => m.usuario_id));
  // Los miembros actuales SIEMPRE se listan (marcados), aunque la empresa tenga más personas de las que se cargaron: guardar reemplaza la
  // lista de miembros, y uno que no se ve se perdería. La búsqueda del servidor suma más personas para elegir.
  const [extras, setExtras] = useState<PersonaOpcion[]>([]);
  const [q, setQ] = useState("");
  const [buscando, iniciar] = useTransition();
  const [errorBuscar, setErrorBuscar] = useState<EstadoAccion>({});
  const conocidas = new Set(personas.map((p) => p.usuario_id));
  const visibles = [...personas, ...(equipo?.miembros.filter((m) => !conocidas.has(m.usuario_id)).map((m) => ({ usuario_id: m.usuario_id, email: m.email })) ?? [])];
  for (const e of extras) if (!visibles.some((v) => v.usuario_id === e.usuario_id)) visibles.push(e);
  const hayMas = totalPersonas > personas.length;
  const buscar = () =>
    iniciar(async () => {
      const r = await buscarPersonasAction(persona, q);
      setErrorBuscar(r);
      setExtras((prev) => [...prev, ...r.personas.filter((x) => !prev.some((y) => y.usuario_id === x.usuario_id))]);
    });
  return (
    <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-4">
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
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
        {hayMas ? (
          <div className="flex gap-1.5">
            <Input aria-label="Buscar personas para sumar" placeholder={`Buscar entre ${totalPersonas} personas`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); buscar(); } }} className="h-9" />
            <Button type="button" variant="outline" size="sm" disabled={buscando} onClick={buscar}>
              {buscando ? "Buscando…" : "Buscar"}
            </Button>
          </div>
        ) : null}
        {errorBuscar.error ? <Nota tono="bad"><TextoDeError estado={errorBuscar} /></Nota> : null}
        <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto rounded-lg border border-line p-2">
          {visibles.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay personas en la empresa.</p> : null}
          {visibles.map((p) => (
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
