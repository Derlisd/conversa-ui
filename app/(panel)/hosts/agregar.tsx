"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/componentes/boton-envio";
import estilos from "../accesos.module.css";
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
  const [estado, accion] = useActionState<EstadoHost, FormData>(agregarHostAction, {});
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.agregado) setHost("");
  }
  return (
    <form action={accion} className={estilos.formulario}>
      <h2>Permitir un host</h2>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      {estado.agregado && hosts.includes(estado.agregado) ? (
        <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
          Ahora se puede mandar a {estado.agregado}.
        </p>
      ) : null}
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="host-nuevo">
          Host
        </label>
        <input id="host-nuevo" name="host" value={host} onChange={(e) => setHost(e.target.value)} placeholder="cdn.ejemplo.com" autoComplete="off" spellCheck={false} className={estilos.entrada} />
      </div>
      <BotonEnvio enCurso="Agregando…" className={estilos.primario}>
        Agregar host
      </BotonEnvio>
    </form>
  );
}
