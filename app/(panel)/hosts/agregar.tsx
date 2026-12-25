"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, Campo, Card, CardContent, CardHeader, CardTitle, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { useAccionDeLaPersona } from "../persona";
import { agregarHostAction, type EstadoHost } from "./acciones";

/**
 * Un host no es un secreto. `action={accion}` directo (ver `CrearLlave`): sin él, un envío antes de hidratar sería un GET.
 *
 * **Recibe la lista actual para no mentir.** El aviso "Ahora se puede mandar a X" vive en el estado de ESTE formulario, que
 * no se desmonta cuando la lista cambia por otra razón: agregar X y después quitarlo dejaba el aviso en pantalla, debajo de
 * una lista donde X ya no estaba y de un párrafo de política que decía lo contrario. Dos mensajes de la misma pantalla
 * contradiciéndose, en la pantalla donde lo que está en juego es a qué destinos se puede mandar. Visto a ojo, no por un test.
 * No se arregla remontando el formulario con una `key` por la lista: la lista cambia **también** cuando el alta sale bien, y
 * eso borraría el aviso en el mismo instante en que hay que darlo.
 */
export function AgregarHost({ hosts }: { hosts: string[] }) {
  const [host, setHost] = useState("");
  const [estado, accion, pendiente] = useActionState<EstadoHost, FormData>(useAccionDeLaPersona(agregarHostAction), {});
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.agregado) setHost("");
  }
  return (
    <Card className="gap-4 py-5">
      <CardHeader>
        <CardTitle>
          <h2 className="font-display text-base font-semibold">Permitir un host</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form action={accion} {...conservarLoEscrito(estado.recargar)} className="flex max-w-md flex-col gap-4">
          {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
          {estado.agregado && hosts.includes(estado.agregado) ? (
            <div role="status">
              <Nota tono="ok">Ahora se puede mandar a {estado.agregado}.</Nota>
            </div>
          ) : null}
          <Campo etiqueta="Host" id="host-nuevo">
            <Input name="host" value={host} onChange={(e) => setHost(e.target.value)} placeholder="cdn.ejemplo.com" autoComplete="off" spellCheck={false} className="font-mono" />
          </Campo>
          <BotonEnviar disabled={pendiente} className="w-fit">
            {pendiente ? "Agregando…" : "Agregar host"}
          </BotonEnviar>
        </form>
      </CardContent>
    </Card>
  );
}
