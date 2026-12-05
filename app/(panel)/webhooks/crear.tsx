"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/componentes/boton-envio";
import { SecretoUnaVez } from "@/componentes/secreto-una-vez";
import estilos from "../accesos.module.css";
import { crearWebhookAction, type EstadoWebhook } from "./acciones";
import { EVENTOS } from "./catalogo";

/** Igual que `CrearLlave`: `action={accion}` directo, y el secreto de firma de la respuesta se pinta UNA vez. */
export function CrearWebhook() {
  // Ver `CrearLlave`: cerrar la caja remonta el formulario y descarta el estado con el secreto.
  const [ronda, setRonda] = useState(0);
  return <FormularioWebhook key={ronda} alCerrar={() => setRonda((r) => r + 1)} />;
}

function FormularioWebhook({ alCerrar }: { alCerrar: () => void }) {
  const [url, setUrl] = useState("");
  const [eventos, setEventos] = useState<string[]>([]);
  const [estado, accion] = useActionState<EstadoWebhook, FormData>(crearWebhookAction, {});
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.creado) {
      setUrl("");
      setEventos([]);
    }
  }
  return (
    <>
      {estado.creado ? (
        <SecretoUnaVez
          titulo="Endpoint registrado"
          aviso="Este es el secreto con el que firmamos cada envío. Copialo ahora: es la única vez que se muestra, y si lo perdés hay que quitar el endpoint y registrarlo de nuevo."
          valor={estado.creado.secreto}
          alCerrar={alCerrar}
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
        <BotonEnvio enCurso="Registrando…" className={estilos.primario}>
          Registrar endpoint
        </BotonEnvio>
      </form>
    </>
  );
}
