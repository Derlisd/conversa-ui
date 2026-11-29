"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { esClaveSecreta, etiquetaDeClave } from "@/lib/credenciales";
import { renovarCredencialesAction, type EstadoRenovar } from "./acciones";
import estilos from "./canales.module.css";

/**
 * Pide TODAS las claves que la API dice que el canal necesita: renovar las reemplaza juntas, y con una sola el canal
 * se quedaría sin las demás. Manda y nunca rellena (la API no devuelve las credenciales).
 *
 * Los valores se CONSERVAN si la acción vuelve con error: con `action={...}` React 19 resetea el formulario al
 * terminar y quien se olvidó de UNA clave retipearía el token entero. Por eso se manda en `onSubmit` (sin reset
 * automático) y se limpia a mano sólo cuando se guardó. Lo que se conserva es lo que el navegador ya tenía: la acción
 * no devuelve ningún valor, así que no hay un viaje de vuelta con credenciales.
 *
 * Sin `required` a propósito: un campo vacío lo dice la pantalla, con la lista de lo que falta.
 */
export function RenovarCredenciales({ canalId, claves }: { canalId: string; claves: readonly string[] }) {
  const [estado, accion, pendiente] = useActionState<EstadoRenovar, FormData>(renovarCredencialesAction.bind(null, canalId), {});
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.hecho) formulario.current?.reset();
  }, [estado]);

  return (
    <details className={estilos.renovar}>
      <summary>Renovar credenciales</summary>
      <form
        ref={formulario}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);
          startTransition(() => accion(datos));
        }}
      >
        <p className={estilos.ayuda}>
          Al guardar se reemplazan <b>todas</b> las credenciales de este canal por las que escribas acá: completá todos los campos, porque lo
          anterior no se conserva. No las probamos contra el proveedor; el estado de arriba se actualiza cuando lo vuelva a medir.
        </p>
        {estado.error ? (
          <p role="alert" className={`${estilos.aviso} ${estilos.mal}`}>
            {estado.error}
          </p>
        ) : null}
        {estado.hecho ? (
          <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
            Guardamos las credenciales nuevas. Todavía no sabemos si funcionan: lo vas a ver arriba cuando se mida de nuevo.
          </p>
        ) : null}
        {claves.map((clave) => (
          <div className={estilos.campo} key={clave}>
            <label className={estilos.etiqueta} htmlFor={`${canalId}-${clave}`}>
              {etiquetaDeClave(clave)}
            </label>
            <input
              id={`${canalId}-${clave}`}
              name={`cred_${clave}`}
              type={esClaveSecreta(clave) ? "password" : "text"}
              autoComplete={esClaveSecreta(clave) ? "new-password" : "off"}
              spellCheck={false}
              className={estilos.entrada}
            />
          </div>
        ))}
        <button type="submit" disabled={pendiente} className={estilos.primario}>
          {pendiente ? "Guardando…" : "Reemplazar todas las credenciales"}
        </button>
      </form>
    </details>
  );
}
