"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { Button, Campo, Etiqueta, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { type AceptarAprendizaje, type Aprendizaje, enConversaciones, faltaParaAgregar, MAX_PREGUNTA_APRENDER, MAX_RESPUESTA_APRENDER } from "@/lib/aprender";
import { type EquiposParaReglas, MAX_CUANDO, MAX_PREGUNTAR, REGLA_NUEVA } from "@/lib/reglas-bot";
import { usePersona } from "../../persona";
import { agregarAlBotAction, descartarTemaAction, type EstadoAprenderAccion } from "./acciones";

/** Radix Select no admite valor vacío. */
const SIN_EQUIPO = "__sin_equipo__";

/** Un tema con su sugerencia ya editable: se corrige y se agrega en el mismo lugar. */
export function TarjetaTema({ tema, equipos }: { tema: Aprendizaje; equipos: EquiposParaReglas }) {
  const persona = usePersona();
  const [tipo, setTipo] = useState(tema.tipo);
  const [pregunta, setPregunta] = useState(tema.pregunta);
  const [respuesta, setRespuesta] = useState(tema.respuesta ?? "");
  const [regla, setRegla] = useState(tema.regla ?? { ...REGLA_NUEVA, accion: "PERSONA" as const });
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [ocupado, iniciar] = useTransition();
  const correr = (accion: () => Promise<EstadoAprenderAccion>) => {
    setAviso({});
    iniciar(async () => setAviso(await accion()));
  };
  const agregar = (e: FormEvent) => {
    e.preventDefault();
    const datos: AceptarAprendizaje = tipo === "DATO" ? { tipo, pregunta, respuesta } : { tipo, regla };
    const falta = faltaParaAgregar(datos);
    if (falta) return setAviso({ error: falta });
    correr(() => agregarAlBotAction(persona, tema.id, datos));
  };
  return (
    <article aria-label={tema.pregunta} className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-0 font-display text-base font-semibold break-words">{tema.pregunta}</h3>
        {tema.casos > 0 && <Etiqueta tono="info">{enConversaciones(tema.casos)}</Etiqueta>}
        {tema.fuente && <span className="min-w-0 text-xs break-all text-muted-foreground">De {tema.fuente}</span>}
        {tema.conversaciones.length > 0 && (
          <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            {tema.conversaciones.map((c, i) => (
              <Link key={c} href={`/bandeja?c=${c}`} className="underline">
                {tema.conversaciones.length === 1 ? "Ver la conversación" : `Ver conversación ${i + 1}`}
              </Link>
            ))}
          </span>
        )}
      </div>
      <form onSubmit={agregar} className="flex flex-col gap-4">
        <Campo etiqueta="La próxima vez, el bot…">
          <Select value={tipo} onValueChange={(v) => setTipo(v as Aprendizaje["tipo"])}>
            <SelectTrigger className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DATO">Responde él mismo</SelectItem>
              <SelectItem value="REGLA">Lo pasa a una persona</SelectItem>
            </SelectContent>
          </Select>
        </Campo>
        {tipo === "DATO" ? (
          <>
            <Campo etiqueta="Pregunta">
              <Input value={pregunta} maxLength={MAX_PREGUNTA_APRENDER} onChange={(e) => setPregunta(e.target.value)} />
            </Campo>
            <Campo etiqueta="Respuesta" ayuda={tema.cita ? `Dice: «${tema.cita}»` : tema.respuesta ? "Sale de lo que contestó tu equipo. Revisá que valga para todos los clientes." : "Tu equipo todavía no contestó esto de una forma que sirva para todos: escribila vos."}>
              <Textarea rows={3} value={respuesta} maxLength={MAX_RESPUESTA_APRENDER} onChange={(e) => setRespuesta(e.target.value)} />
            </Campo>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Cuando el cliente…">
              <Input value={regla.cuando} maxLength={MAX_CUANDO} placeholder="Ej.: quiere cambiar un producto" onChange={(e) => setRegla({ ...regla, cuando: e.target.value })} />
            </Campo>
            <Campo etiqueta="Antes le pregunta (opcional)">
              <Input value={regla.preguntar} maxLength={MAX_PREGUNTAR} placeholder="Ej.: el número de pedido" onChange={(e) => setRegla({ ...regla, preguntar: e.target.value })} />
            </Campo>
            {equipos.equipos.length > 0 && (
              <Campo etiqueta="Equipo que lo atiende" ayuda={equipos.ruteo ? undefined : "Tiene efecto con el reparto por equipo activado en Ruteo."}>
                <Select value={regla.equipo ?? SIN_EQUIPO} onValueChange={(v) => setRegla({ ...regla, equipo: v === SIN_EQUIPO ? null : v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SIN_EQUIPO}>El que decida el ruteo</SelectItem>
                    {equipos.equipos.map((e) => (
                      <SelectItem key={e.clave} value={e.clave}>
                        {e.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            )}
          </div>
        )}
        <Aviso estado={aviso} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={ocupado}>
            Agregar al bot
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => correr(() => descartarTemaAction(persona, tema.id))}>
            Descartar
          </Button>
        </div>
      </form>
    </article>
  );
}
