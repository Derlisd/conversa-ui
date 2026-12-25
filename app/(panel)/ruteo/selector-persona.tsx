"use client";

import { useState, useTransition } from "react";
import { Button, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import type { EstadoAccion } from "@/lib/formulario";
import type { PersonaOpcion } from "@/lib/ruteo-tipos";
import { usePersona } from "../persona";
import { buscarPersonasAction } from "./acciones";
import { Seleccion } from "./campos";

type Props = {
  name: string;
  /** La persona elegida de entrada (puede no estar entre las cargadas). */
  valor: string;
  personas: PersonaOpcion[];
  /** Cuántas personas hay en la empresa; si es más de las cargadas, aparece el buscador. */
  total: number;
  /** El texto de la opción vacía (`null` = no hay opción vacía). */
  vacio: string | null;
  id?: string;
  etiqueta?: string;
  /** Cómo se llama a la persona elegida si no está cargada y no se la conoce por email. */
  nombreActual?: string;
  className?: string;
  prefijo?: string;
};

/**
 * Un selector de personas. Con pocas personas es un `<select>`; si la empresa tiene más de las que se cargaron, suma un buscador que
 * consulta al servidor (`q`) y reemplaza las opciones. La persona ya elegida siempre queda como opción, aunque no esté en la lista:
 * guardar nunca la cambia sin que se note.
 */
export function SelectorPersona({ name, valor, personas, total, vacio, id, etiqueta, nombreActual, className, prefijo = "" }: Props) {
  const persona = usePersona();
  const [opciones, setOpciones] = useState(personas);
  const [q, setQ] = useState("");
  const [buscando, iniciar] = useTransition();
  const [error, setError] = useState<EstadoAccion>({});
  const [sinResultados, setSinResultados] = useState(false);
  const [elegido, setElegido] = useState(valor);
  // Las que ya se vieron (cargadas o buscadas): una persona elegida no pierde su nombre aunque la próxima búsqueda no la traiga.
  const [vistas, setVistas] = useState<Map<string, string>>(() => new Map(personas.map((p) => [p.usuario_id, p.email])));
  const hayMas = total > personas.length;
  const conActual = elegido && !opciones.some((p) => p.usuario_id === elegido) ? [{ usuario_id: elegido, email: vistas.get(elegido) ?? nombreActual ?? "La persona elegida" }, ...opciones] : opciones;
  const buscar = () =>
    iniciar(async () => {
      const r = await buscarPersonasAction(persona, q);
      setError(r);
      if (r.error) return;
      setSinResultados(r.personas.length === 0);
      if (r.personas.length > 0 || q.trim() === "") {
        const nuevas = r.personas.length > 0 ? r.personas : personas;
        setVistas((v) => new Map([...v, ...nuevas.map((p) => [p.usuario_id, p.email] as const)]));
        setOpciones(nuevas);
      }
    });
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {hayMas ? (
        <div className="flex gap-1.5">
          <Input
            aria-label={`Buscar persona${etiqueta ? ` (${etiqueta})` : ""}`}
            placeholder={`Buscar entre ${total} personas`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                buscar();
              }
            }}
            className="h-9"
          />
          <Button type="button" variant="outline" size="sm" disabled={buscando} onClick={buscar}>
            {buscando ? "Buscando…" : "Buscar"}
          </Button>
        </div>
      ) : null}
      {error.error ? <Nota tono="bad"><TextoDeError estado={error} /></Nota> : null}
      {sinResultados ? <p className="text-xs text-muted-foreground">Nadie coincide con esa búsqueda.</p> : null}
      <Seleccion id={id} name={name} value={elegido} onChange={(e) => setElegido(e.target.value)} aria-label={etiqueta} className={className}>
        {vacio !== null ? <option value="">{vacio}</option> : null}
        {conActual.map((p) => (
          <option key={p.usuario_id} value={p.usuario_id}>
            {prefijo + p.email}
          </option>
        ))}
      </Seleccion>
    </div>
  );
}
