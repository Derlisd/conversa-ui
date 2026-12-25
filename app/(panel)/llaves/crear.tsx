"use client";

import { useActionState, useState } from "react";
import { useAlOcultarse, BotonEnviar, Campo, CajaSecreto, Input, Nota, SeccionFormulario } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { GrupoCasillas } from "../casillas";
import { useAccionDeLaPersona } from "../persona";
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
  // Lo mismo pasa al salir de la pantalla (Activity): al volver con «Atrás» la llave ya no está.
  const [ronda, setRonda] = useState(0);
  useAlOcultarse(() => setRonda((r) => r + 1));
  return <FormularioLlave key={ronda} alCerrar={() => setRonda((r) => r + 1)} />;
}

function FormularioLlave({ alCerrar }: { alCerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [tipos, setTipos] = useState<string[]>([]);
  const [estado, accion] = useActionState<EstadoLlave, FormData>(useAccionDeLaPersona(crearLlaveAction), {});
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
    <div className="flex flex-col gap-4">
      {estado.creada ? (
        <CajaSecreto
          titulo={`Llave creada: ${estado.creada.nombre}`}
          aviso="Copiala ahora: es la única vez que se muestra. Después sólo vas a ver su comienzo, y si la perdés hay que crear otra."
          valor={estado.creada.plaintext}
          alCerrar={alCerrar}
        />
      ) : null}
      <form action={accion} {...conservarLoEscrito(estado.recargar)} className="flex flex-col gap-4">
        <SeccionFormulario titulo="Crear una llave" descripcion="Elegí qué puede hacer y con qué tipos de canal.">
          {estado.error ? (
            <div className="col-span-full">
              <Nota tono="bad"><TextoDeError estado={estado} /></Nota>
            </div>
          ) : null}
          <Campo etiqueta="Nombre" id="llave-nombre" ayuda="Sirve para reconocerla después en la lista.">
            <Input name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" />
          </Campo>
          <GrupoCasillas leyenda="Permisos" nombre="scopes" opciones={PERMISOS} elegidas={scopes} onAlternar={(v) => setScopes((l) => alternar(l, v))} />
          <GrupoCasillas
            leyenda="Tipos de canal que puede usar"
            nombre="tipos_canal"
            opciones={TIPOS_DE_CANAL}
            elegidas={tipos}
            onAlternar={(v) => setTipos((l) => alternar(l, v))}
          />
          <div className="col-span-full">
            <BotonEnviar enCurso="Creando…">Crear llave</BotonEnviar>
          </div>
        </SeccionFormulario>
      </form>
    </div>
  );
}
