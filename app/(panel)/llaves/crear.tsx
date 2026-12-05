"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/componentes/boton-envio";
import { SecretoUnaVez } from "@/componentes/secreto-una-vez";
import estilos from "../accesos.module.css";
import { crearLlaveAction, type EstadoLlave } from "./acciones";
import { PERMISOS, TIPOS_DE_CANAL } from "./catalogo";

/**
 * El formulario de "crear una llave" y, cuando se creó, la llave en claro: UNA vez. Los campos son controlados (no son
 * secretos) para que un error no obligue a marcar todo de nuevo; se vacían cuando la llave se creó.
 *
 * `action={accion}` con la Server Action DIRECTA (nada de `onSubmit` + `preventDefault`): sin `action`, un envío antes de
 * hidratar sería un GET nativo con los campos en la URL; con ella degrada a un POST real. El secreto de la respuesta no
 * pasa por la URL ni por ningún estado persistente: sólo se pinta, y "Ya la guardé" (o recargar) lo saca.
 */
export function CrearLlave() {
  // Cerrar la caja del secreto REMONTA el formulario (`key` nuevo): el estado de `useActionState`, con el secreto adentro, se descarta.
  const [ronda, setRonda] = useState(0);
  return <FormularioLlave key={ronda} alCerrar={() => setRonda((r) => r + 1)} />;
}

function FormularioLlave({ alCerrar }: { alCerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [tipos, setTipos] = useState<string[]>([]);
  const [estado, accion] = useActionState<EstadoLlave, FormData>(crearLlaveAction, {});
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    if (estado.creada) {
      setNombre("");
      setScopes([]);
      setTipos([]);
    }
  }
  const alternar = (lista: string[], valor: string) => (lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor]);

  return (
    <>
      {estado.creada ? (
        <SecretoUnaVez
          titulo={`Llave creada: ${estado.creada.nombre}`}
          aviso="Copiala ahora: es la única vez que se muestra. Después sólo vas a ver su comienzo, y si la perdés hay que crear otra."
          valor={estado.creada.plaintext}
          alCerrar={alCerrar}
        />
      ) : null}
      <form action={accion} className={estilos.formulario}>
        <h2>Crear una llave</h2>
        {estado.error ? (
          <p role="alert" className={estilos.aviso}>
            {estado.error}
          </p>
        ) : null}
        <div className={estilos.campo}>
          <label className={estilos.etiqueta} htmlFor="llave-nombre">
            Nombre
          </label>
          <input id="llave-nombre" name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" className={estilos.entrada} />
        </div>
        <fieldset className={estilos.campo}>
          <legend className={estilos.etiqueta}>Permisos</legend>
          {PERMISOS.map((p) => (
            <label key={p.valor} className={estilos.casilla}>
              <input type="checkbox" name="scopes" value={p.valor} checked={scopes.includes(p.valor)} onChange={() => setScopes((l) => alternar(l, p.valor))} />
              {p.etiqueta}
            </label>
          ))}
        </fieldset>
        <fieldset className={estilos.campo}>
          <legend className={estilos.etiqueta}>Tipos de canal que puede usar</legend>
          {TIPOS_DE_CANAL.map((t) => (
            <label key={t.valor} className={estilos.casilla}>
              <input type="checkbox" name="tipos_canal" value={t.valor} checked={tipos.includes(t.valor)} onChange={() => setTipos((l) => alternar(l, t.valor))} />
              {t.etiqueta}
            </label>
          ))}
        </fieldset>
        <BotonEnvio enCurso="Creando…" className={estilos.primario}>
          Crear llave
        </BotonEnvio>
      </form>
    </>
  );
}
