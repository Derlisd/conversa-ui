"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button, Campo, Input, Textarea } from "@/components/ui";
import type { Equipo, RespuestaRapida } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import { Seleccion } from "../../ruteo/campos";
import { Formulario } from "../lista";
import { crearRespuestaAction, editarRespuestaAction } from "./acciones";

const ATAJO = /^[a-z0-9_-]{1,32}$/;
const VARIABLES = [
  ["cliente", "Nombre del cliente", "Insertar el nombre del cliente"],
  ["persona", "Tu nombre", "Insertar el nombre de quien responde"],
  ["empresa", "Empresa", "Insertar el nombre de la empresa"],
] as const;

type Props = {
  respuesta?: RespuestaRapida;
  equipos: Equipo[];
  empresa: string;
  alTerminar(r: EstadoAccion): void;
  alCancelar(): void;
};

export function FormularioRespuesta({ respuesta, equipos, empresa, alTerminar, alCancelar }: Props) {
  const [atajo, setAtajo] = useState(respuesta?.atajo ?? "");
  const [titulo, setTitulo] = useState(respuesta?.titulo ?? "");
  const [texto, setTexto] = useState(respuesta?.texto ?? "");
  const [equipo, setEquipo] = useState(respuesta?.equipo_id ?? "");
  const caja = useRef<HTMLTextAreaElement>(null);
  /** Dónde dejar el cursor después de insertar: recién cuando el texto nuevo está en la caja. */
  const cursor = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (cursor.current === null) return;
    caja.current?.focus();
    caja.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  }, [texto]);

  const insertar = (variable: string) => {
    const marca = `{{${variable}}}`;
    const desde = caja.current?.selectionStart ?? texto.length;
    const hasta = caja.current?.selectionEnd ?? desde;
    cursor.current = desde + marca.length;
    setTexto(texto.slice(0, desde) + marca + texto.slice(hasta));
  };
  const ejemplo: Record<string, string> = { cliente: "Cliente", persona: "Ana", empresa };
  const previa = texto.replace(/\{\{(cliente|persona|empresa)\}\}/g, (_, v: string) => ejemplo[v]);
  const datos = { atajo: atajo.replace(/^\//, ""), titulo: titulo.trim(), texto: texto.trim(), equipo_id: equipo || null };

  return (
    <Formulario
      validar={() => {
        if (!ATAJO.test(datos.atajo)) return "El atajo lleva de 1 a 32 letras minúsculas, números, guion o guion bajo, sin espacios.";
        if (!datos.titulo) return "Escribí un título.";
        if (!datos.texto) return "Escribí el texto de la respuesta.";
        return datos.texto.length > 2000 ? "El texto llega hasta 2000 caracteres." : null;
      }}
      guardar={(persona) => (respuesta ? editarRespuestaAction(persona, respuesta.id, datos) : crearRespuestaAction(persona, datos))}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
      textoGuardar={respuesta ? "Guardar" : "Crear respuesta"}
    >
      <Campo etiqueta="Atajo" requerido ayuda="Se usa escribiendo / y el atajo. Por ejemplo: /horarios.">
        <Input value={atajo} onChange={(e) => setAtajo(e.target.value)} maxLength={33} autoComplete="off" spellCheck={false} />
      </Campo>
      <Campo etiqueta="Título" requerido>
        <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} autoComplete="off" />
      </Campo>
      <Campo etiqueta="Texto" requerido>
        <Textarea ref={caja} rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} />
      </Campo>
      <div role="group" aria-label="Datos que se completan solos" className="flex flex-wrap gap-2">
        {VARIABLES.map(([variable, nombre, etiqueta]) => (
          <Button key={variable} type="button" variant="outline" size="sm" aria-label={etiqueta} onClick={() => insertar(variable)}>
            + {nombre}
          </Button>
        ))}
      </div>
      {texto && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-muted-foreground">Así se ve</p>
          <p className="rounded-lg bg-muted p-3 text-sm break-words whitespace-pre-wrap text-ink">{previa}</p>
        </div>
      )}
      <Campo etiqueta="La usa">
        <Seleccion value={equipo} onChange={(e) => setEquipo(e.target.value)}>
          <option value="">Toda la empresa</option>
          {equipos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
          {equipo && !equipos.some((e) => e.id === equipo) && <option value={equipo}>Equipo inactivo</option>}
        </Seleccion>
      </Campo>
    </Formulario>
  );
}
