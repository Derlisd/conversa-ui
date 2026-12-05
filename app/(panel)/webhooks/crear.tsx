"use client";

import { useActionState, useState } from "react";
import { SecretoUnaVez } from "@/componentes/secreto-una-vez";
import estilos from "../accesos.module.css";
import { crearWebhookAction, type EstadoWebhook } from "./acciones";
import { EVENTOS } from "./catalogo";

/** Igual que `CrearLlave`: `action={accion}` directo, y el secreto de firma de la respuesta se pinta UNA vez. */
export function CrearWebhook() {
  const [url, setUrl] = useState("");
  const [eventos, setEventos] = useState<string[]>([]);
  const [estado, accion, pendiente] = useActionState<EstadoWebhook, FormData>(crearWebhookAction, {});
  const [visto, setVisto] = useState(estado);
  const [cerrado, setCerrado] = useState<EstadoWebhook | null>(null);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.creado) {
      setUrl("");
      setEventos([]);
    }
  }
  return (
    <>
      {estado.creado && cerrado !== estado ? (
        <SecretoUnaVez
          titulo="Endpoint registrado"
          aviso="Este es el secreto con el que firmamos cada envío. Copialo ahora: es la única vez que se muestra, y si lo perdés hay que quitar el endpoint y registrarlo de nuevo."
          valor={estado.creado.secreto}
          alCerrar={() => setCerrado(estado)}
        />
      ) : null}
      <form action={accion} className={estilos.formulario}>
        <h2>Registrar un endpoint</h2>
        {estado.error ? (
          <p role="alert" className={estilos.aviso}>
            {estado.error}
          </p>
        ) : null}
        <div className={estilos.campo}>
          <label className={estilos.etiqueta} htmlFor="webhook-url">
            URL
          </label>
          <input id="webhook-url" name="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tuservicio.com/hook" autoComplete="off" spellCheck={false} className={estilos.entrada} />
        </div>
        <fieldset className={estilos.campo}>
          <legend className={estilos.etiqueta}>Avisarme cuando</legend>
          {EVENTOS.map((e) => (
            <label key={e.valor} className={estilos.casilla}>
              <input
                type="checkbox"
                name="eventos"
                value={e.valor}
                checked={eventos.includes(e.valor)}
                onChange={() => setEventos((l) => (l.includes(e.valor) ? l.filter((v) => v !== e.valor) : [...l, e.valor]))}
              />
              {e.etiqueta}
            </label>
          ))}
        </fieldset>
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Registrando…" : "Registrar endpoint"}
        </button>
      </form>
    </>
  );
}
