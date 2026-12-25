"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { formatearFecha } from "@/lib/formato";
import type { EstadoAccion } from "@/lib/formulario";
import type { EstadoClaveIa } from "@/lib/costos";
import { ConfirmarSinJs } from "../confirmar-sin-js";
import { usePersona } from "../persona";
import { borrarClaveAction, guardarClaveAction, probarClaveAction } from "./acciones";
import { Seccion } from "./seccion";

function Resultado({ estado }: { estado: EstadoAccion }) {
  if (estado.error) return <Nota tono="bad"><TextoDeError estado={estado} /></Nota>;
  if (estado.hecho)
    return (
      <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
        {estado.hecho}
      </div>
    );
  return null;
}

function EstadoDeLaClave({ e }: { e: EstadoClaveIa }) {
  if (!e.usa_clave_propia) return <p className="text-sm text-muted-foreground">Hoy las respuestas de IA usan el plan de Novasis Conecta. No hay una clave propia cargada.</p>;
  const rechazada = e.estado === "RECHAZADA";
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink">
        Clave cargada, termina en <b className="font-mono tabular-nums">{e.terminada_en}</b>
        {e.probada_en ? <span className="text-muted-foreground"> · probada el {formatearFecha(e.probada_en)}</span> : null}
      </p>
      {rechazada ? (
        <Nota tono="bad">
          {e.motivo === "SIN_SALDO"
            ? "Tu cuenta del proveedor no tiene saldo. Cargá saldo y tocá «Probar de nuevo»: mientras tanto, el asistente no puede responder con tu clave."
            : "El proveedor no aceptó la clave. Cargá una nueva: mientras tanto, el asistente no puede responder con tu clave."}
        </Nota>
      ) : (
        <Nota tono="ok">La clave funciona: tus respuestas de IA se pagan en tu cuenta del proveedor.</Nota>
      )}
    </div>
  );
}

/** «Probar de nuevo» con su resultado. Se monta con `key` de la clave cargada: al borrarla (o cambiarla) el resultado viejo no queda. */
function ProbarDeNuevo() {
  const [probada, probar] = useActionState<EstadoAccion, FormData>(probarClaveAction.bind(null, usePersona()), {});
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <Resultado estado={probada} />
      <form action={probar}>
        <BotonEnviar enCurso="Probando…">Probar de nuevo</BotonEnviar>
      </form>
    </div>
  );
}

/**
 * Clave propia de IA. **La clave entra y no vuelve**: el campo es `type="password"`, sin autocompletar, y se vacía después de cada
 * envío (React reinicia el formulario al terminar la acción), salvo que no se haya mandado por ser de otra empresa; la acción nunca la devuelve y la API solo informa los últimos 4
 * caracteres. Con el interruptor apagado la API da 404 y la página ni monta esta tarjeta.
 */
export function ClaveIa({ estado }: { estado: EstadoClaveIa }) {
  const persona = usePersona();
  const [guardada, guardar] = useActionState<EstadoAccion, FormData>(guardarClaveAction.bind(null, persona), {});
  return (
    <Seccion id="clave" titulo="Clave propia de IA" ayuda="Si querés pagar el consumo de IA en tu propia cuenta del proveedor (OpenRouter), cargá tu clave. Probamos que funcione antes de guardarla.">
      <div className="flex max-w-xl flex-col gap-4">
        <EstadoDeLaClave e={estado} />
        {estado.usa_clave_propia ? (
          <div className="flex flex-wrap items-start gap-4">
            <ProbarDeNuevo key={estado.terminada_en ?? "sin-clave"} />
            <ConfirmarSinJs etiqueta="Borrar la clave" consecuencia="Las respuestas vuelven a usar el plan de Novasis. Tu clave se elimina de nuestros sistemas." confirmar="Sí, borrar la clave" enCurso="Borrando…" accion={borrarClaveAction.bind(null, persona)} />
          </div>
        ) : null}

        <form action={guardar} {...conservarLoEscrito(guardada.recargar)} className="flex flex-col gap-3 border-t border-line/60 pt-4" autoComplete="off">
          <Resultado estado={guardada} />
          <Campo etiqueta={estado.usa_clave_propia ? "Reemplazar por una clave nueva" : "Tu clave"} ayuda="Pegala completa, sin espacios. Después de guardarla no se vuelve a mostrar.">
            <Input name="clave" type="password" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={200} required />
          </Campo>
          <div>
            <BotonEnviar enCurso="Probando y guardando…">Probar y guardar</BotonEnviar>
          </div>
        </form>
      </div>
    </Seccion>
  );
}
