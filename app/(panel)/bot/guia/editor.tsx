"use client";

import { ArrowUp, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, Campo, Input, Textarea } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { LARGO_CONSEJO, LARGO_PREGUNTA, MAX_PREGUNTAS, PRIORIDAD, PRIORIDADES, errorDeCampo, limpiarCambio, validarCambio, type CambioGuia, type ErroresGuia, type Guia } from "@/lib/guia-venta";
import { usePersona } from "../../persona";
import { aceptarSugerenciaAction, guardarGuiaAction, type EstadoGuiaAccion } from "./acciones";

type Props = { guia: Guia; /** Se parte de la sugerencia de la IA. */ borrador: boolean; alTerminar(r: EstadoGuiaAccion): void; alCancelar(): void };

/** Editar en el lugar: hasta 3 preguntas en orden, qué se ofrece primero y un consejo. */
export function EditorGuia({ guia, borrador, alTerminar, alCancelar }: Props) {
  const persona = usePersona();
  const desde = (borrador && guia.sugerida) || guia;
  // La `id` es solo para que React no mezcle los campos al quitar o mover una pregunta.
  const [preguntas, setPreguntas] = useState(() => (desde.preguntas.length ? desde.preguntas : [""]).map((texto, id) => ({ id, texto })));
  const proxima = useRef(preguntas.length);
  const [priorizar, setPriorizar] = useState(guia.priorizar);
  const [consejo, setConsejo] = useState(desde.consejo ?? "");
  const [errores, setErrores] = useState<ErroresGuia>({});
  const [estado, setEstado] = useState<EstadoGuiaAccion>({});
  const [enviando, iniciar] = useTransition();
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => formulario.current?.querySelector("input")?.focus(), []);

  const id = `editor-${guia.clave}`;
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const datos: CambioGuia = { preguntas: preguntas.map((p) => p.texto), priorizar, consejo };
    const mal = validarCambio(datos);
    setErrores(mal ?? {});
    setEstado({});
    if (mal) return;
    const limpio = limpiarCambio(datos);
    // Si no tocó nada de la sugerencia, es aceptarla: queda anotada como de la IA.
    const igual = borrador && guia.sugerida && priorizar === guia.priorizar && JSON.stringify(limpio) === JSON.stringify(limpiarCambio({ ...guia.sugerida, priorizar }));
    iniciar(async () => {
      const r = igual ? await aceptarSugerenciaAction(persona, guia.clave) : await guardarGuiaAction(persona, guia.clave, limpio, borrador);
      if (!r.error) return alTerminar(r);
      if (r.campo) setErrores(errorDeCampo(r.campo, r.error));
      else setEstado(r);
    });
  };
  const mover = (i: number) => setPreguntas((ps) => ps.map((p, j) => (j === i - 1 ? ps[i] : j === i ? ps[i - 1] : p)));

  return (
    <form
      ref={formulario}
      noValidate
      onSubmit={enviar}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented && !enviando) alCancelar();
      }}
      className="flex min-w-0 flex-col gap-4"
    >
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-1 font-semibold">Preguntas, en orden</legend>
        <p className="text-xs text-muted-foreground">El bot elige la primera que el cliente todavía no haya contestado. Podés dejarlo sin preguntas.</p>
        {preguntas.map((p, i) => (
          <div key={p.id} className="flex items-start gap-1.5">
            <Campo etiqueta={`Pregunta ${i + 1}`} error={errores.preguntas?.[i]} className="flex-1">
              <Input value={p.texto} maxLength={LARGO_PREGUNTA} autoComplete="off" onChange={(e) => setPreguntas((ps) => ps.map((q) => (q.id === p.id ? { ...q, texto: e.target.value } : q)))} />
            </Campo>
            <Button type="button" variant="ghost" size="icon-sm" className="mt-5" aria-label={`Subir pregunta ${i + 1}`} disabled={i === 0} onClick={() => mover(i)}>
              <ArrowUp aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" className="mt-5" aria-label={`Quitar pregunta ${i + 1}`} onClick={() => setPreguntas((ps) => ps.filter((q) => q.id !== p.id))}>
              <X aria-hidden />
            </Button>
          </div>
        ))}
        {preguntas.length < MAX_PREGUNTAS && (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setPreguntas((ps) => [...ps, { id: proxima.current++, texto: "" }])}>
            <Plus aria-hidden />
            Agregar pregunta
          </Button>
        )}
      </fieldset>
      <fieldset className="flex flex-col gap-2" aria-describedby={errores.priorizar ? `${id}-priorizar-error` : undefined}>
        <legend className="mb-1 font-semibold">Ofrece primero</legend>
        {PRIORIDADES.map((v) => (
          <label key={v} className="flex items-start gap-2">
            <input type="radio" name={`${id}-priorizar`} value={v} checked={priorizar === v} onChange={() => setPriorizar(v)} className="mt-1" />
            <span>
              <span className="font-medium">{PRIORIDAD[v].nombre}</span>
              <span className="block text-xs text-muted-foreground">{PRIORIDAD[v].explicacion}</span>
            </span>
          </label>
        ))}
        {errores.priorizar && (
          <p id={`${id}-priorizar-error`} role="alert" className="text-xs text-bad-ink">
            {errores.priorizar}
          </p>
        )}
      </fieldset>
      <Campo etiqueta="Consejo para el bot (opcional)" ayuda={`Por ejemplo: «Preguntá para quién es antes de recomendar un talle». ${consejo.length}/${LARGO_CONSEJO}`} error={errores.consejo}>
        <Textarea value={consejo} maxLength={LARGO_CONSEJO} onChange={(e) => setConsejo(e.target.value)} />
      </Campo>
      <Aviso estado={errores.general ? { error: errores.general } : estado} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={enviando || estado.recargar}>
          {enviando ? "Guardando…" : borrador ? "Guardar y usar" : "Guardar"}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={enviando} onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
