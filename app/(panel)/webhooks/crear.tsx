"use client";

import { useActionState, useState } from "react";
import { useAlOcultarse, BotonEnviar, Campo, CajaSecreto, Input, Nota, SeccionFormulario } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { GrupoCasillas } from "../casillas";
import { useAccionDeLaPersona } from "../persona";
import { crearWebhookAction, type EstadoWebhook } from "./acciones";
import { EVENTOS } from "./catalogo";

/** Igual que `CrearLlave`: `action={accion}` directo, y el secreto de firma de la respuesta se pinta UNA vez. */
export function CrearWebhook() {
  // Ver `CrearLlave`: cerrar la caja remonta el formulario y descarta el estado con el secreto.
  // También al salir de la pantalla (Activity): al volver con «Atrás» el secreto ya no está.
  const [ronda, setRonda] = useState(0);
  useAlOcultarse(() => setRonda((r) => r + 1));
  return <FormularioWebhook key={ronda} alCerrar={() => setRonda((r) => r + 1)} />;
}

function FormularioWebhook({ alCerrar }: { alCerrar: () => void }) {
  const [url, setUrl] = useState("");
  const [eventos, setEventos] = useState<string[]>([]);
  const [estado, accion] = useActionState<EstadoWebhook, FormData>(useAccionDeLaPersona(crearWebhookAction), {});
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.creado) {
      setUrl("");
      setEventos([]);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      {estado.creado ? (
        <CajaSecreto
          titulo="Endpoint registrado"
          aviso="Este es el secreto con el que firmamos cada envío. Copialo ahora: es la única vez que se muestra, y si lo perdés hay que quitar el endpoint y registrarlo de nuevo."
          valor={estado.creado.secreto}
          alCerrar={alCerrar}
        />
      ) : null}
      <form action={accion} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-4">
        <SeccionFormulario titulo="Registrar un endpoint" descripcion="Firmamos cada envío con un secreto que se muestra una sola vez.">
          {estado.error ? (
            <div className="col-span-full">
              <Nota tono="bad"><TextoDeError estado={estado} /></Nota>
            </div>
          ) : null}
          <Campo etiqueta="URL" id="webhook-url" ancho>
            <Input name="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tuservicio.com/hook" autoComplete="off" spellCheck={false} className="font-mono" />
          </Campo>
          <GrupoCasillas
            leyenda="Avisarme cuando"
            nombre="eventos"
            opciones={EVENTOS}
            elegidas={eventos}
            onAlternar={(v) => setEventos((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]))}
          />
          <div className="col-span-full">
            <BotonEnviar enCurso="Registrando…">Registrar endpoint</BotonEnviar>
          </div>
        </SeccionFormulario>
      </form>
    </div>
  );
}
